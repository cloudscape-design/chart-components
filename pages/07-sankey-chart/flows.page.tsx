// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import Checkbox from "@cloudscape-design/components/checkbox";

import { SankeyChart, SankeyChartProps } from "../../lib/components";
import { PageSettings, PageSettingsForm, useChartSettings } from "../common/page-settings";
import { Page, PageSection } from "../common/templates";

interface ThisPageSettings extends PageSettings {
  inverted?: boolean;
}

const series: SankeyChartProps.SeriesOptions = {
  name: "Requests",
  type: "sankey",
  nodes: [
    { id: "cdn", name: "CDN" },
    { id: "api", name: "API gateway" },
    { id: "static", name: "Static assets" },
    { id: "orders", name: "Orders service" },
    { id: "catalog", name: "Catalog service" },
    { id: "cache", name: "Cache" },
    { id: "database", name: "Database" },
  ],
  data: [
    { from: "cdn", to: "static", weight: 4200 },
    { from: "cdn", to: "api", weight: 2600 },
    { from: "api", to: "orders", weight: 900 },
    { from: "api", to: "catalog", weight: 1700 },
    { from: "orders", to: "database", weight: 900 },
    { from: "catalog", to: "cache", weight: 1200 },
    { from: "catalog", to: "database", weight: 500 },
  ],
};

export default function () {
  const { settings, setSettings, chartProps } = useChartSettings<ThisPageSettings>({ sankey: true });
  const inverted = settings.inverted ?? false;
  return (
    <Page
      title="Sankey chart: flows"
      subtitle="The page shows a sankey chart with named nodes and a tooltip that reports the share of the total
        flow. Toggle a legend item to hide a node together with every flow that passes through it. Invert the
        chart to lay the flows out from top to bottom."
      settings={
        <PageSettingsForm
          selectedSettings={[
            "height",
            "showLegend",
            "showLegendTitle",
            "legendPosition",
            "tooltipSize",
            {
              content: (
                <Checkbox checked={inverted} onChange={({ detail }) => setSettings({ inverted: detail.checked })}>
                  Invert chart
                </Checkbox>
              ),
            },
          ]}
        />
      }
    >
      <PageSection title="Sankey chart">
        <SankeyChart
          {...chartProps.sankey}
          chartHeight={settings.height}
          ariaLabel="Request flow between services"
          series={series}
          inverted={inverted}
          filter={{ seriesFilter: true }}
          tooltip={{
            ...chartProps.sankey.tooltip,
            details(flow) {
              const share = (value: number) => `${((value / flow.totalValue) * 100).toFixed(1)}%`;
              return flow.type === "node"
                ? [
                    { key: "Incoming requests", value: flow.incomingValue.toLocaleString("en-US") },
                    { key: "Outgoing requests", value: flow.outgoingValue.toLocaleString("en-US") },
                    { key: "Share of total", value: share(flow.nodeValue) },
                  ]
                : [
                    { key: "Requests", value: flow.linkValue.toLocaleString("en-US") },
                    { key: "Share of total", value: share(flow.linkValue) },
                  ];
            },
          }}
        />
      </PageSection>
    </Page>
  );
}
