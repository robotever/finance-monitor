<template>
 <main class="research-home workspace-grid">
  <MarketObservation class="workspace-observation"/>
  <SectorBoard class="workspace-sectors"/>
  <FixedMarketCharts class="workspace-charts"/>
  <MarketResearchRadar class="workspace-radar"/>
  <CrossMarketRisk class="workspace-risk"/>
 </main>
</template>
<script setup lang="ts">
import {createSectorBoard} from '../../tools/market_dashboard/hithink_board_app.js'
import FixedMarketCharts from '@/components/FixedMarketCharts.vue'
import CrossMarketRisk from '@/components/CrossMarketRisk.vue'
import MarketResearchRadar from '@/components/MarketResearchRadar.vue'
import MarketObservation from '@/components/MarketObservation.vue'
const SectorBoard = createSectorBoard({snapshot:true,live:true,embedded:true})
</script>
<style>
.research-home.workspace-grid{max-width:none;display:grid;gap:10px;padding:10px;align-items:start}
.workspace-grid>*{min-width:0;margin:0}.workspace-grid>.preview-compact{max-width:none;margin:0;padding:10px!important}.workspace-grid .preview-compact .module-header h2{margin:0}
@media(min-width:1350px){
 .research-home.workspace-grid{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);grid-template-areas:"observation sectors" "charts sectors" "radar risk"}
 .workspace-observation{grid-area:observation}.workspace-sectors{grid-area:sectors}.workspace-charts{grid-area:charts}.workspace-radar{grid-area:radar}.workspace-risk{grid-area:risk}
}
.workspace-grid .terminal-panel,.workspace-grid .preview-compact{background:#131c1f;border-color:#2c4044}
.workspace-grid .module-header h2,.workspace-grid .module-header h1{color:#edf8f6}
.workspace-grid .preview-panel{border-top:2px solid #73d9dc}
.workspace-grid .preview-panel:nth-child(2){border-top-color:#a4ef6d}
.workspace-grid .preview-panel:nth-child(3){border-top-color:#ff9879}
.workspace-grid .preview-gain{color:#ff887b}.workspace-grid .preview-loss{color:#55deb3}
</style>
