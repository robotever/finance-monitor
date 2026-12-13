<template>
 <main class="research-home workspace-grid">
  <div class="workspace-column"><MarketObservation/></div>
  <div id="sector-research" class="workspace-column"><SectorBoard/></div>
  <div class="workspace-column supporting"><FixedMarketCharts id="global-charts"/><CrossMarketRisk/></div>
 </main>
</template>
<script setup lang="ts">
import {createSectorBoard} from '../../tools/market_dashboard/hithink_board_app.js'
import FixedMarketCharts from '@/components/FixedMarketCharts.vue'
import CrossMarketRisk from '@/components/CrossMarketRisk.vue'
import MarketObservation from '@/components/MarketObservation.vue'
const SectorBoard = createSectorBoard({snapshot:true,live:true,embedded:true})
</script>
<style>
.workspace-grid :is(#market-research-radar,#sector-research,#global-charts,#cross-market-risk){scroll-margin-top:62px}
.workspace-grid :is(#market-research-radar,#sector-research,#global-charts,#cross-market-risk,#market-observation):focus{outline:none}

.research-home.workspace-grid{max-width:none;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:10px;align-items:start}
.workspace-column{display:grid;gap:10px;min-width:0;align-content:start}
.workspace-column>*{min-width:0;margin:0}.workspace-column>.preview-compact{max-width:none;margin:0;padding:10px!important}.workspace-grid .preview-compact .module-header h2{margin:0}
@media(min-width:1350px){
 .workspace-column.supporting{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}
}
.workspace-grid .terminal-panel,.workspace-grid .preview-compact{background:#131c1f;border-color:#2c4044}
.workspace-grid .module-header h2,.workspace-grid .module-header h1{color:#edf8f6}
.workspace-grid .preview-panel{border-top:2px solid #73d9dc}
.workspace-grid .preview-panel:nth-child(2){border-top-color:#a4ef6d}
.workspace-grid .preview-panel:nth-child(3){border-top-color:#ff9879}
.workspace-grid .preview-gain{color:#ff887b}.workspace-grid .preview-loss{color:#55deb3}
</style>
