import { useEffect, useMemo, useRef } from "react";
import { BarChart, HeatmapChart, LineChart, PieChart } from "echarts/charts";
import { CalendarComponent, GridComponent, LegendScrollComponent, TitleComponent, TooltipComponent, VisualMapContinuousComponent } from "echarts/components";
import { init, use } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import type { EChartsOption, EChartsType } from "echarts";
import type { WidgetChartOutput } from "@/app/store/widget-output";
import { useIntl } from "@/app/locale";

use([
  BarChart, HeatmapChart, LineChart, PieChart, CalendarComponent, GridComponent, LegendScrollComponent,
  TitleComponent, TooltipComponent, VisualMapContinuousComponent, SVGRenderer,
]);

export function EChartsChart({ chart, titleInset = 8 }: { chart: WidgetChartOutput; titleInset?: number }) {
  const { t } = useIntl();
  const { label, height = 210 } = chart;
  const option = useMemo<EChartsOption>(() => {
    const spec = chart.option;
    const cartesian = spec.series.some(({ type }) => type === "line" || type === "bar");
    if (!cartesian) return spec;

    const legend = spec.legend?.show !== false ? spec.legend : undefined;
    const legendTop = legend?.top;
    const legendBottom = legend && legendTop === undefined ? legend.bottom ?? 4 : undefined;
    const legendSpace = 34;
    const titleSpace = spec.title?.subtext ? 54 : spec.title ? 34 : 12;
    return {
      ...spec,
      ...(legendBottom === undefined ? {} : { legend: { ...legend, bottom: legendBottom } }),
      grid: {
        left: 10,
        right: 12,
        top: Math.max(titleSpace, legendTop === undefined ? 0 : legendTop + legendSpace),
        bottom: legendBottom === undefined ? 6 : legendBottom + legendSpace,
        outerBoundsMode: "same", outerBoundsContain: "axisLabel", ...spec.grid,
      },
    };
  }, [chart.option]);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    let chart: EChartsType | undefined;
    const titleWidth = () => Math.max(0, node.clientWidth - titleInset * 2);
    const styleChart = () => {
      const styles = getComputedStyle(node);
      const theme = (name: string) => styles.getPropertyValue(`--color-${name}`).trim();
      chart?.setOption({
        ...option,
        animation: false,
        color: option.color ?? [theme("accent"), "#6794e1", theme("danger"), "#dc8f4f", "#9671b5", "#50a0a3"],
        textStyle: { color: theme("soft"), fontFamily: styles.fontFamily },
        ...(option.title && !Array.isArray(option.title) ? { title: {
          top: 4, itemGap: 4, ...option.title,
          textStyle: { color: theme("ink"), width: titleWidth(), overflow: "truncate" },
          subtextStyle: { color: theme("soft"), width: titleWidth(), overflow: "truncate" },
        } } : {}),
        ...(option.legend && !Array.isArray(option.legend) ? { legend: {
          ...option.legend, textStyle: { ...option.legend.textStyle, color: theme("soft") },
        } } : {}),
        tooltip: {
          ...option.tooltip, renderMode: "richText", confine: true, backgroundColor: theme("panel"),
          borderColor: theme("line"), textStyle: { color: theme("ink") },
        },
      }, { notMerge: true });
    };
    const resize = () => {
      if (!node.clientWidth || !node.clientHeight) return;
      if (chart) {
        chart.resize();
        if (option.title) {
          const width = titleWidth();
          chart.setOption({ title: { textStyle: { width }, subtextStyle: { width } } });
        }
      } else {
        chart = init(node, undefined, { renderer: "svg" });
        styleChart();
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    scheme.addEventListener("change", styleChart);
    resize();
    return () => {
      observer.disconnect();
      scheme.removeEventListener("change", styleChart);
      chart?.dispose();
    };
  }, [option, titleInset]);

  return <div ref={container} role="img" aria-label={label ?? chart.option.title?.text ?? t("widgetChartView")}
    className="w-full min-w-0 overflow-hidden" style={{ height }} />;
}
