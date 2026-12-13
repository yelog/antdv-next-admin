import type {
  PrimaryColor,
  SidebarTheme,
  LayoutMode,
  PageAnimation,
} from "@/types/layout";

import { generate } from "@ant-design/colors";
import { defineStore } from "pinia";
import { computed, onScopeDispose, ref } from "vue";

import { defaultPreferences } from "@/settings";

const PAGE_ANIMATION_VALUES: Set<string> = new Set([
  "fade",
  "slide-left",
  "slide-right",
  "slide-up",
  "slide-down",
  "zoom",
  "zoom-big",
  "none",
]);

export const PRIMARY_COLOR_HEX_MAP: Record<PrimaryColor, string> = {
  blue: "#1890ff",
  green: "#52c41a",
  purple: "#722ed1",
  red: "#f5222d",
  orange: "#fa8c16",
  cyan: "#13c2c2",
};

const isPrimaryColor = (color: string): color is PrimaryColor =>
  Object.hasOwn(PRIMARY_COLOR_HEX_MAP, color);

const clearCustomPrimaryColorStyles = () => {
  const rootStyle = document.documentElement.style;
  rootStyle.removeProperty("--color-primary");
  for (let index = 1; index <= 10; index += 1) {
    rootStyle.removeProperty(`--color-primary-${index}`);
  }
};

export const useSettingsStore = defineStore("settings", () => {
  // State
  const primaryColor = ref(defaultPreferences.primaryColor);
  const customPrimaryColor = ref(defaultPreferences.customPrimaryColor);
  const primaryColorHex = computed(
    () => customPrimaryColor.value || PRIMARY_COLOR_HEX_MAP[primaryColor.value],
  );
  const sidebarTheme = ref(defaultPreferences.sidebarTheme);
  const layoutMode = ref(defaultPreferences.layoutMode);
  const pageAnimation = ref(defaultPreferences.pageAnimation);
  const motionQuery =
    typeof window === "undefined" ? undefined : window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const prefersReducedMotion = ref(motionQuery?.matches ?? false);
  const effectivePageAnimation = computed<PageAnimation>(() =>
    prefersReducedMotion.value ? "none" : pageAnimation.value,
  );
  const grayMode = ref(defaultPreferences.grayMode);
  const rememberTabState = ref(defaultPreferences.rememberTabState);
  const showLanguageSwitch = ref(defaultPreferences.showLanguageSwitch);

  if (motionQuery) {
    const updateReducedMotion = (event: MediaQueryListEvent): void => {
      prefersReducedMotion.value = event.matches;
    };
    motionQuery.addEventListener("change", updateReducedMotion);
    onScopeDispose(() => motionQuery.removeEventListener("change", updateReducedMotion));
  }

  // Actions
  const applyPrimaryColor = (color: PrimaryColor) => {
    primaryColor.value = color;
    customPrimaryColor.value = "";
    const hex = PRIMARY_COLOR_HEX_MAP[color];
    clearCustomPrimaryColorStyles();
    document.documentElement.setAttribute("data-primary-color", color);
    document.documentElement.style.setProperty("--ant-primary-color", hex);
  };

  const setPrimaryColor = (color: PrimaryColor) => {
    applyPrimaryColor(color);
    localStorage.setItem("app-primary-color", color);
    localStorage.removeItem("app-custom-primary-color");
  };

  const applyCustomPrimaryColor = (hex: string) => {
    customPrimaryColor.value = hex;
    document.documentElement.removeAttribute("data-primary-color");

    // Generate color scales from the custom color
    const colors = generate(hex);

    // Set base color
    document.documentElement.style.setProperty("--color-primary", hex);
    document.documentElement.style.setProperty("--ant-primary-color", hex);

    // Set color scales (1-10)
    colors.forEach((color, index) => {
      document.documentElement.style.setProperty(
        `--color-primary-${index + 1}`,
        color,
      );
    });
  };

  const setCustomPrimaryColor = (hex: string) => {
    applyCustomPrimaryColor(hex);
    localStorage.setItem("app-custom-primary-color", hex);
  };

  const setSidebarTheme = (theme: SidebarTheme) => {
    sidebarTheme.value = theme;
    localStorage.setItem("app-sidebar-theme", theme);
  };

  const setLayoutMode = (mode: LayoutMode) => {
    layoutMode.value = mode;
    localStorage.setItem("app-layout-mode", mode);
  };

  const setPageAnimation = (animation: PageAnimation) => {
    pageAnimation.value = animation;
    localStorage.setItem("app-page-animation", animation);
  };

  const setGrayMode = (enabled: boolean) => {
    grayMode.value = enabled;
    document.documentElement.classList.toggle("gray-mode", enabled);
    localStorage.setItem("app-gray-mode", enabled.toString());
  };

  const setRememberTabState = (enabled: boolean) => {
    rememberTabState.value = enabled;
    localStorage.setItem("app-remember-tab-state", enabled.toString());
  };

  const setShowLanguageSwitch = (enabled: boolean) => {
    showLanguageSwitch.value = enabled;
    localStorage.setItem("app-show-language-switch", enabled.toString());
  };

  const resetSettings = () => {
    setPrimaryColor(defaultPreferences.primaryColor);
    if (defaultPreferences.customPrimaryColor) {
      setCustomPrimaryColor(defaultPreferences.customPrimaryColor);
    }
    setSidebarTheme(defaultPreferences.sidebarTheme);
    setLayoutMode(defaultPreferences.layoutMode);
    setPageAnimation(defaultPreferences.pageAnimation);
    setGrayMode(defaultPreferences.grayMode);
    setRememberTabState(defaultPreferences.rememberTabState);
    setShowLanguageSwitch(defaultPreferences.showLanguageSwitch);
  };

  const initSettings = () => {
    // Restore from localStorage
    const savedPrimaryColor = localStorage.getItem("app-primary-color");
    const savedCustomPrimaryColor = localStorage.getItem(
      "app-custom-primary-color",
    );
    const savedSidebarTheme = localStorage.getItem("app-sidebar-theme");
    const savedLayoutMode = localStorage.getItem("app-layout-mode");
    const savedPageAnimation = localStorage.getItem(
      "app-page-animation",
    ) as PageAnimation;
    const savedGrayMode = localStorage.getItem("app-gray-mode");
    const savedRememberTabState = localStorage.getItem(
      "app-remember-tab-state",
    );
    const savedShowLanguageSwitch = localStorage.getItem(
      "app-show-language-switch",
    );

    if (savedPrimaryColor && isPrimaryColor(savedPrimaryColor)) {
      primaryColor.value = savedPrimaryColor;
      customPrimaryColor.value = "";
    }
    if (savedCustomPrimaryColor) customPrimaryColor.value = savedCustomPrimaryColor;
    if (typeof document !== "undefined") {
      if (customPrimaryColor.value) applyCustomPrimaryColor(customPrimaryColor.value);
      else applyPrimaryColor(primaryColor.value);
    }
    if (savedSidebarTheme === "light" || savedSidebarTheme === "dark") {
      sidebarTheme.value = savedSidebarTheme;
    }
    if (savedLayoutMode === "horizontal" || savedLayoutMode === "vertical") {
      layoutMode.value = savedLayoutMode;
    }
    if (savedPageAnimation && PAGE_ANIMATION_VALUES.has(savedPageAnimation)) {
      pageAnimation.value = savedPageAnimation;
    }
    if (savedGrayMode !== null) grayMode.value = savedGrayMode === "true";
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("gray-mode", grayMode.value);
    }
    if (savedRememberTabState !== null) rememberTabState.value = savedRememberTabState !== "false";
    if (savedShowLanguageSwitch !== null) {
      showLanguageSwitch.value = savedShowLanguageSwitch !== "false";
    }
  };

  return {
    // State
    primaryColor,
    customPrimaryColor,
    primaryColorHex,
    sidebarTheme,
    layoutMode,
    pageAnimation,
    prefersReducedMotion,
    effectivePageAnimation,
    grayMode,
    rememberTabState,
    showLanguageSwitch,
    // Actions
    setPrimaryColor,
    setCustomPrimaryColor,
    setSidebarTheme,
    setLayoutMode,
    setPageAnimation,
    setGrayMode,
    setRememberTabState,
    setShowLanguageSwitch,
    resetSettings,
    initSettings,
  };
});
