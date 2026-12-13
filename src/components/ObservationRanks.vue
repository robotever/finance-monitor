<template>
 <section class="mini-ranks">
  <header><h3>{{title}}</h3><span>{{unit}}</span></header>
  <div class="columns">
   <div v-for="column in columns" :key="column.name">
    <div class="rank-heading"><b>{{column.name}}</b><time>{{column.date}}</time></div>
    <div v-for="(row,i) in column.rows" :key="i" class="rank-item" :title="row.hint">
     <i v-if="row.bar" :style="{width:row.bar+'%'}"></i>
     <small>{{i+1}}</small><span>{{row.name}}</span><b>{{row.value}}</b>
    </div>
    <small v-if="!column.rows.length">{{column.empty}}</small>
   </div>
  </div>
  <slot/>
 </section>
</template>
<script setup lang="ts">
defineProps<{title:string;unit:string;columns:{name:string;date:string;empty:string;rows:{name:string;value:string;hint:string;bar?:number}[]}[]}>()
</script>
<style scoped>
.mini-ranks{min-width:0;background:#172529;color:#d9ecec;border:1px solid #345157;border-top:2px solid #76dfdf;border-radius:7px;padding:8px 10px;font-size:12px;container-type:inline-size}
header,.rank-heading{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:3px;margin-bottom:5px}
h3{margin:0;color:#9be9df;font-size:13px;font-weight:600}
header span,time,small{font-size:10px;color:#a6bcbe}
.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.columns>div{--tone:#ff937b;min-width:0}
.columns>div+div{--tone:#78ddd7}
.rank-heading{margin-bottom:2px}
b{color:var(--tone);font-weight:600}
.rank-item{display:grid;grid-template-columns:12px minmax(0,1fr) auto;align-items:center;gap:4px;position:relative;padding-inline:3px;line-height:22px;border-bottom:1px solid #2c4044;font-variant-numeric:tabular-nums}
.rank-item span,.rank-item b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rank-item i{position:absolute;height:85%;background:var(--tone);opacity:.1;pointer-events:none}
@container(max-width:365px){.columns{gap:7px}.rank-item{font-size:11px;padding:0;gap:2px}.rank-heading{font-size:11px}}
@container(max-width:270px){.columns{grid-template-columns:1fr}}
</style>
