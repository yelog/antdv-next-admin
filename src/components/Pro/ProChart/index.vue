<template>
  <div class="pro-chart">
    <div v-if="title || subTitle || $slots.extra" class="pro-chart-header">
      <div>
        <h3 v-if="title" class="pro-chart-title">{{ title }}</h3>
        <p v-if="subTitle" class="pro-chart-subtitle">{{ subTitle }}</p>
      </div>
      <slot name="extra" />
    </div>
    <div class="pro-chart-body" :style="{ height: normalizedHeight }">
      <a-spin v-if="loading" class="pro-chart-spin" />
      <v-chart
        v-else
        :option="mergedOption"
        :theme="isDark ? 'dark' : undefined"
        autoresize
        class="pro-chart-canvas"
        @click="emit('itemClick', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ProChartType } from "@/types/pro";
import type { ECElementEvent } from "echarts/core";

import { LineChart, BarChart, PieChart, RadarChart } from "echarts/charts";
import {
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  RadarComponent,
} from "echarts/components";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { computed } from "vue";
import VChart from "vue-echarts";

import { useSettingsStore } from "@/stores/settings";
import { useThemeStore } from "@/stores/theme";

use([
  CanvasRenderer,
  LineChart,
  BarChart,
  PieChart,
  RadarChart,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  RadarComponent,
]);

interface ChartItem {
  name: string;
  value: number;
  max?: number;
}

interface Props {
  type: ProChartType;
  data: ChartItem[];
  height?: number | string;
  title?: string;
  subTitle?: string;
  loading?: boolean;
  option?: Record<string, unknown>;
}

const CATEGORY_COLORS = ["#158a77", "#be791d", "#8a6ed4", "#d45c76", "#5687ab", "#6e964d"];

const props = withDefaults(defineProps<Props>(), {
  height: 300,
  loading: false,
});

const emit = defineEmits<{ itemClick: [params: ECElementEvent] }>();

const themeStore = useThemeStore();
const settingsStore = useSettingsStore();
const isDark = computed(() => themeStore.isDark);

const normalizedHeight = computed(() => {
  return typeof props.height === "number" ? `${props.height}px` : props.height;
});

const generatedOption = computed(() => {
  const { type, data } = props;

  if (type === "pie" || type === "donut") {
    return {
      tooltip: { trigger: "item" },
      legend: { bottom: 0 },
      series: [
        {
          type: "pie",
          radius: type === "donut" ? ["45%", "70%"] : "70%",
          data: data.map((item) => ({ name: item.name, value: item.value })),
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowOffsetX: 0,
              shadowColor: "rgba(0, 0, 0, 0.5)",
            },
          },
        },
      ],
    };
  }

  if (type === "radar") {
    const indicator = data.map((item) => ({
      name: item.name,
      max: item.max ?? 100,
    }));
    return {
      tooltip: {},
      radar: { indicator },
      series: [
        {
          type: "radar",
          data: [{ value: data.map((item) => item.value) }],
        },
      ],
    };
  }

  // line, bar, area
  const categories = data.map((item) => item.name);
  const values = data.map((item) => item.value);

  return {
    tooltip: { trigger: "axis" },
    grid: { left: "3%", right: "4%", bottom: "3%", containLabel: true },
    xAxis: { type: "category", data: categories },
    yAxis: { type: "value" },
    series: [
      {
        type: type === "area" ? "line" : type,
        data: values,
        smooth: type === "line" || type === "area",
        areaStyle: type === "area" ? {} : undefined,
      },
    ],
  };
});

function withComponentOverrides(value: unknown, overrides: Record<string, unknown>): unknown {
  if (Array.isArray(value)) {
    return value.map((component: unknown) => withComponentOverrides(component, overrides));
  }

  return value === undefined || (typeof value === "object" && value !== null)
    ? { ...value, ...overrides }
    : value;
}

const mergedOption = computed(() => {
  const option = {
    color: [settingsStore.primaryColorHex, ...CATEGORY_COLORS],
    backgroundColor: "transparent",
    animation: true,
    ...generatedOption.value,
    ...props.option,
  };
  if (!settingsStore.prefersReducedMotion) return option;

  return {
    ...option,
    animation: false,
    axisPointer: withComponentOverrides(props.option?.axisPointer, { animation: false }),
    series: withComponentOverrides(option.series, {
      animation: false,
      universalTransition: false,
    }),
    tooltip: withComponentOverrides(option.tooltip, { transitionDuration: 0 }),
  };
});
</script>

<style scoped lang="scss">
.pro-chart {
  .pro-chart-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;

    .pro-chart-title {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: var(--color-text-primary);
    }

    .pro-chart-subtitle {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--color-text-secondary);
    }
  }

  .pro-chart-body {
    position: relative;
  }

  .pro-chart-spin {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }

  .pro-chart-canvas {
    width: 100%;
    height: 100%;
  }
}
</style>
