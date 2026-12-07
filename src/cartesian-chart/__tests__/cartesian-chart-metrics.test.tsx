// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { render } from "@testing-library/react";
import highcharts from "highcharts";
import { beforeEach, expect, test, vi } from "vitest";

import CartesianChart, { CartesianChartProps } from "../../../lib/components/cartesian-chart";
import { useTelemetry } from "../../../lib/components/internal/base-component/use-telemetry";

vi.mock("../../../lib/components/internal/base-component/use-telemetry", () => ({ useTelemetry: vi.fn() }));

const series: CartesianChartProps.SeriesOptions[] = [{ type: "line", name: "Line", data: [1, 2, 3] }];

beforeEach(() => vi.mocked(useTelemetry).mockClear());

test.each([
  { name: "without zoom", zoom: undefined, hasZoom: false },
  { name: "with zoom disabled", zoom: { enabled: false }, hasZoom: false },
  { name: "with zoom enabled", zoom: { enabled: true }, hasZoom: true },
])("reports zoom usage in metadata $name", ({ zoom, hasZoom }) => {
  render(<CartesianChart highcharts={highcharts} series={series} zoom={zoom} />);
  expect(useTelemetry).toHaveBeenCalledWith("CartesianHighcharts", {
    props: expect.anything(),
    metadata: { hasZoom },
  });
});
