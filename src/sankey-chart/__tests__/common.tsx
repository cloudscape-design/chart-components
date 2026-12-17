// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { createRef, forwardRef, useState } from "react";
import { render } from "@testing-library/react";
import type Highcharts from "highcharts";

import "@cloudscape-design/components/test-utils/dom";
import { TestI18nProvider } from "../../../lib/components/internal/utils/test-i18n-provider";
import SankeyChart, { SankeyChartProps } from "../../../lib/components/sankey-chart";
import createWrapper from "../../../lib/components/test-utils/dom";

export const ref = createRef<SankeyChartProps.Ref>();

export const series: SankeyChartProps.SeriesOptions = {
  name: "Flow",
  type: "sankey",
  data: [
    { from: "Visitors", to: "Signups", weight: 40 },
    { from: "Visitors", to: "Bounced", weight: 60 },
    { from: "Signups", to: "Customers", weight: 10 },
  ],
};

export const StatefulChart = forwardRef((props: SankeyChartProps, ref: React.Ref<SankeyChartProps.Ref>) => {
  const [visibleNodes, setVisibleNodes] = useState<readonly string[]>(props.visibleNodes ?? []);
  return (
    <SankeyChart
      ref={ref}
      {...props}
      visibleNodes={visibleNodes}
      onVisibleNodesChange={(event) => {
        setVisibleNodes(event.detail.visibleNodes);
        props.onVisibleNodesChange?.(event);
      }}
    />
  );
});

type TestProps = Partial<SankeyChartProps> & {
  highcharts: null | typeof Highcharts;
  i18nProvider?: Record<string, Record<string, string>>;
};

export function renderSankeyChart({ i18nProvider, ...props }: TestProps, Component = SankeyChart) {
  const ComponentWrapper = (props: SankeyChartProps) => {
    return i18nProvider ? (
      <TestI18nProvider messages={i18nProvider}>
        <Component ref={ref} {...props} />
      </TestI18nProvider>
    ) : (
      <Component ref={ref} {...props} />
    );
  };
  const { rerender } = render(<ComponentWrapper series={null} {...(props as SankeyChartProps)} />);
  return {
    wrapper: createWrapper().findSankeyHighcharts()!,
    rerender: (props: TestProps) => rerender(<ComponentWrapper series={null} {...(props as SankeyChartProps)} />),
  };
}

export function renderStatefulSankeyChart(props: TestProps) {
  return renderSankeyChart(props, StatefulChart);
}
