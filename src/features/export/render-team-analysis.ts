import type { TeamExport } from './export-model';
import { colors, panel, setFont, wrap } from './canvas-tools';
import { exportImage, sheetMargin as margin, sheetWidth } from './render-poster';
import { translate } from '../../i18n/runtime';
import { typeName } from '../../i18n/format-domain';
import type { Translate } from '../../i18n/messages';

const contentWidth = sheetWidth - margin * 2;
const labelWidth = 190;
const columnWidth = (contentWidth - labelWidth) / 6;
const rowHeight = 32;
const coverageColumns = 8;
const coverageRowHeight = 38;

const defenseMarks = (t: Translate) => [
  { value: 4, label: t('exportAnalysis.strongWeakness'), symbol: '▲▲', color: colors.strongWeak },
  { value: 2, label: t('exportAnalysis.weakness'), symbol: '▲', color: colors.weak },
  { value: 1, label: t('exportAnalysis.normalDamage'), symbol: '●', color: null },
  { value: 0.5, label: t('exportAnalysis.resistance'), symbol: '▼', color: colors.resist },
  { value: 0.25, label: t('exportAnalysis.strongResistance'), symbol: '▼▼', color: colors.strongResist },
  { value: 0, label: t('exportAnalysis.immunity'), symbol: '◆', color: colors.immune },
  { value: null, label: t('teamAnalysis.emptySlot'), symbol: '—', color: null },
];

function drawDefenseMark(ctx: CanvasRenderingContext2D, value: number | null, x: number, y: number, marks: ReturnType<typeof defenseMarks>) {
  const mark = marks.find(mark => mark.value === value);
  if (!mark) throw new Error(`Unknown damage multiplier: ${value}`);
  if (mark.color) {
    ctx.fillStyle = mark.color;
    ctx.beginPath(); ctx.roundRect(x - 22, y, 44, 24, 6); ctx.fill();
  }
  ctx.fillStyle = mark.color ? colors.background : colors.muted;
  ctx.textAlign = 'center'; setFont(ctx, 14, true);
  ctx.fillText(mark.symbol, x, y + 3);
  ctx.textAlign = 'left';
}

function coverageGroups(model: TeamExport, t: Translate) {
  return [
    { title: t('exportAnalysis.hitSuperEffectively'), types: model.coverage },
    { title: t('exportAnalysis.notHitSuperEffectively'), types: model.defense.map(row => row.type).filter(type => !model.coverage.includes(type)) },
  ];
}

function defenseHeading(ctx: CanvasRenderingContext2D, model: TeamExport) {
  setFont(ctx, 16, true);
  const names = model.slots.map(slot => wrap(ctx, slot.name, columnWidth - 12));
  return { names, height: 24 + Math.max(1, ...names.map(lines => lines.length)) * 20 };
}

/** One pass gives every section position, so the measured height always matches the drawing. */
function teamAnalysisLayout(ctx: CanvasRenderingContext2D, model: TeamExport, top: number, t: Translate) {
  const titleY = top + 32;
  const subtitleY = titleY + 38;
  const legendY = subtitleY + 36;
  const headingY = legendY + 60;
  const heading = defenseHeading(ctx, model);
  const rowsY = headingY + heading.height;
  const coverageTitleY = rowsY + model.defense.length * rowHeight + 32;
  const coverageSubtitleY = coverageTitleY + 38;
  let y = coverageSubtitleY + 40;
  const groups = coverageGroups(model, t).map(group => {
    const groupTitleY = y;
    const typesY = groupTitleY + 36;
    y = typesY + Math.max(1, Math.ceil(group.types.length / coverageColumns)) * coverageRowHeight + 16;
    return { ...group, titleY: groupTitleY, typesY };
  });
  return { titleY, subtitleY, legendY, headingY, heading, rowsY, coverageTitleY, coverageSubtitleY, groups, bottom: y };
}

export function teamAnalysisHeight(ctx: CanvasRenderingContext2D, model: TeamExport): number {
  if (!model.defense.length) return 0;
  return teamAnalysisLayout(ctx, model, 0, translate()).bottom;
}

export function renderTeamAnalysis(ctx: CanvasRenderingContext2D, model: TeamExport, images: Map<string, HTMLImageElement>, top: number) {
  if (!model.defense.length) return;
  const t = translate();
  const marks = defenseMarks(t);
  const layout = teamAnalysisLayout(ctx, model, top, t);
  ctx.fillStyle = colors.ink; setFont(ctx, 24, true);
  ctx.fillText(t('teamAnalysis.defense'), margin, layout.titleY);
  ctx.fillStyle = colors.muted; setFont(ctx, 16);
  ctx.fillText(t('exportAnalysis.defenseSubtitle'), margin, layout.subtitleY);
  marks.forEach((mark, index) => {
    const x = margin + index % 4 * 280;
    const rowY = layout.legendY + Math.floor(index / 4) * 30;
    drawDefenseMark(ctx, mark.value, x + 22, rowY, marks);
    ctx.fillStyle = colors.ink; setFont(ctx, 16);
    ctx.fillText(mark.label, x + 54, rowY + 3);
  });
  ctx.fillStyle = colors.ink; setFont(ctx, 16, true);
  ctx.fillText(t('exportAnalysis.attackType'), margin + 12, layout.headingY + 20);
  layout.heading.names.forEach((lines, index) => {
    const x = margin + labelWidth + columnWidth * (index + 0.5);
    ctx.textAlign = 'center'; setFont(ctx, 14); ctx.fillStyle = colors.muted;
    ctx.fillText(t('export.slot', { slot: index + 1 }), x, layout.headingY);
    setFont(ctx, 16, true); ctx.fillStyle = colors.ink;
    lines.forEach((line, i) => ctx.fillText(line, x, layout.headingY + 20 + i * 20));
  });
  ctx.textAlign = 'left';
  model.defense.forEach((row, index) => {
    const rowY = layout.rowsY + index * rowHeight;
    if (index % 2 === 0) panel(ctx, margin, rowY, contentWidth, rowHeight);
    ctx.drawImage(exportImage(images, `/types/${row.type}.svg`), margin + 12, rowY + 4, 24, 24);
    setFont(ctx, 16, true); ctx.fillStyle = colors.ink;
    ctx.fillText(typeName(t, row.type), margin + 46, rowY + 6);
    row.multipliers.forEach((value, slot) => {
      drawDefenseMark(ctx, value, margin + labelWidth + columnWidth * (slot + 0.5), rowY + 4, marks);
    });
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = colors.ink; setFont(ctx, 24, true);
  ctx.fillText(t('exportAnalysis.attackCoverage', { covered: model.coverage.length, total: model.defense.length }), margin, layout.coverageTitleY);
  ctx.fillStyle = colors.muted; setFont(ctx, 16);
  ctx.fillText(t('exportAnalysis.coverageSubtitle'), margin, layout.coverageSubtitleY);
  layout.groups.forEach(group => {
    ctx.fillStyle = colors.ink; setFont(ctx, 18, true);
    ctx.fillText(group.title, margin, group.titleY);
    setFont(ctx, 16);
    if (!group.types.length) {
      ctx.fillStyle = colors.muted; ctx.fillText(t('common.none'), margin, group.typesY + 4);
    }
    group.types.forEach((type, index) => {
      const x = margin + index % coverageColumns * (contentWidth / coverageColumns);
      const rowY = group.typesY + Math.floor(index / coverageColumns) * coverageRowHeight;
      ctx.drawImage(exportImage(images, `/types/${type}.svg`), x, rowY, 28, 28);
      ctx.fillStyle = colors.ink;
      ctx.fillText(typeName(t, type), x + 38, rowY + 4);
    });
  });
}
