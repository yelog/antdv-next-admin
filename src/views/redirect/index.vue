<template>
  <div />
</template>

<script setup lang="ts">
import { unref } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const { currentRoute, replace } = router;
const { params, query, hash } = unref(currentRoute);
const { path } = params;

const targetPath = Array.isArray(path) ? path.join('/') : path;

replace({
  path: '/' + targetPath,
  query,
  hash,
});
</script>
