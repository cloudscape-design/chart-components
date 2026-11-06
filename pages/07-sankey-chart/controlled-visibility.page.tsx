// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { SankeyChart, SankeyChartProps } from "../../lib/components";
import { PageSettings, PageSettingsForm, SeriesFilter, useChartSettings } from "../common/page-settings";
import { Page, PageSection } from "../common/templates";

interface ThisPageSettings extends PageSettings {
  visibleItems: string;
}

const series: SankeyChartProps.SeriesOptions = {
  name: "Units",
  type: "sankey",
  data: [
    { from: "Warehouse", to: "Store", weight: 500 },
    { from: "Warehouse", to: "Online", weight: 800 },
    { from: "Store", to: "Sold", weight: 420 },
    { from: "Store", to: "Returned", weight: 80 },
    { from: "Online", to: "Sold", weight: 640 },
    { from: "Online", to: "Returned", weight: 160 },
  ],
};

const allNodes = ["Warehouse", "Store", "Online", "Sold", "Returned"];

export default function () {
  const { settings, setSettings } = useChartSettings<ThisPageSettings>({ sankey: true });
  const visibleNodes = (settings.visibleItems ?? allNodes.join(",")).split(",").filter(Boolean);
  return (
    <Page
      title="Sankey chart: visibility API"
      subtitle="This page demonstrates the controllable nodes visibility API. Hiding a node also hides every flow
        that starts or ends at it. Hide every node to see the no-match state."
      settings={
        <PageSettingsForm
          selectedSettings={[
            "showLegend",
            {
              content: (
                <SeriesFilter
                  allSeries={allNodes}
                  visibleSeries={visibleNodes}
                  onVisibleSeriesChange={(visibleSeries) => setSettings({ visibleItems: visibleSeries.join(",") })}
                />
              ),
            },
          ]}
        />
      }
    >
      <PageSection title="Sankey chart">
        <ExampleSankeyChart />
      </PageSection>
    </Page>
  );
}

function ExampleSankeyChart() {
  const { settings, setSettings, chartProps } = useChartSettings<ThisPageSettings>({ sankey: true });
  const visibleNodes = (settings.visibleItems ?? allNodes.join(",")).split(",").filter(Boolean);
  return (
    <SankeyChart
      {...chartProps.sankey}
      chartHeight={400}
      ariaLabel="Units flowing through the fulfillment channels"
      series={series}
      filter={{ seriesFilter: true }}
      nodeTitle={({ nodeName }) => nodeName}
      nodeDescription={({ nodeValue }) => `${nodeValue} units`}
      visibleNodes={visibleNodes}
      onVisibleNodesChange={({ detail: { visibleNodes } }) => setSettings({ visibleItems: visibleNodes.join(",") })}
    />
  );
}
