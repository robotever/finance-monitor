<template>
 <main class="news-workspace">
  <section class="terminal-panel live-news" aria-label="财经快讯"><VerticalTicker/></section>
  <section class="source-reading"><h2>资讯阅读</h2><div class="news-grid">
   <NewsCard v-for="source in NEWS_SOURCES" :key="source.id" :source="source" :data="store.getNews(source.id)" @refresh="store.fetchSource(source.id)"/>
  </div></section>
 </main>
</template>
<script setup lang="ts">
import {onMounted} from 'vue'
import {useNewsStore} from '@/stores/news'
import {NEWS_SOURCES} from '@/api/sources'
import NewsCard from '@/components/NewsCard.vue'
import VerticalTicker from '@/components/VerticalTicker.vue'
const store=useNewsStore()
onMounted(()=>void store.fetchAll())
</script>
<style scoped>
.news-workspace{padding:12px;display:grid;gap:12px}.live-news{max-width:100%}.source-reading h2{margin:8px 0}
</style>
