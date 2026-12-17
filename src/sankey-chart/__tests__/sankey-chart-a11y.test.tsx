// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import highcharts from "highcharts";

import { KeyCode } from "@cloudscape-design/component-toolkit/internal";

import "highcharts/modules/accessibility";
import "highcharts/modules/sankey";
import createWrapper from "../../../lib/components/test-utils/dom";
import { renderSankeyChart, series } from "./common";

const getChart = () => createWrapper().findSankeyHighcharts()!;

function focusApplication() {
  getChart().findApplication()!.focus();
}

function keyDown(keyCode: number) {
  getChart().findApplication()!.keydown(keyCode);
}

// The chart announces the focused element by copying its role and ARIA attributes onto the application element.
function describeFocusedElement() {
  const element = document.activeElement!;
  const role = element.getAttribute("role") ?? element.tagName.toLowerCase();
  const ariaLabel = element.getAttribute("aria-label") ?? "X";
  return `${role}:${ariaLabel}`;
}

const i18nStrings = {
  nodeRoleDescription: "node",
  linkRoleDescription: "link",
  detailPopoverDismissAriaLabel: "Unpin tooltip",
};

describe("SankeyChart: accessibility", () => {
  test("labels the chart with ariaLabel", () => {
    renderSankeyChart({ highcharts, series, ariaLabel: "Visitor flow" });

    focusApplication();

    expect(describeFocusedElement()).toBe("application:Visitor flow");
  });

  test("describes a focused link with both node names and its weight", () => {
    renderSankeyChart({ highcharts, series, ariaLabel: "Visitor flow", i18nStrings });

    focusApplication();
    keyDown(KeyCode.right);

    expect(describeFocusedElement()).toBe("button:link Visitors - Signups, 40. Flow");
  });

  test("moves between links with the arrow keys", () => {
    renderSankeyChart({ highcharts, series, ariaLabel: "Visitor flow", i18nStrings });

    focusApplication();
    keyDown(KeyCode.right);
    keyDown(KeyCode.down);

    expect(describeFocusedElement()).toBe("button:link Visitors - Bounced, 60. Flow");
  });

  test("pins the tooltip on a link and moves focus to its dismiss button", () => {
    const { wrapper } = renderSankeyChart({ highcharts, series, ariaLabel: "Visitor flow", i18nStrings });

    focusApplication();
    keyDown(KeyCode.right);

    expect(document.activeElement!.getAttribute("aria-haspopup")).toBe("true");
    expect(document.activeElement!.getAttribute("aria-expanded")).toBe("false");
    expect(wrapper.findTooltip()!.findDismissButton()).toBe(null);

    keyDown(KeyCode.enter);

    expect(describeFocusedElement()).toBe("button:Unpin tooltip");
    expect(wrapper.findTooltip()!.findDismissButton()).not.toBe(null);
  });

  test("omits the role description when it is not provided", () => {
    renderSankeyChart({ highcharts, series, ariaLabel: "Visitor flow" });

    focusApplication();
    keyDown(KeyCode.right);

    expect(describeFocusedElement()).toBe("button:Visitors - Signups, 40. Flow");
  });

  test("takes the role descriptions from an i18n provider", () => {
    renderSankeyChart({
      highcharts,
      series,
      ariaLabel: "Visitor flow",
      i18nProvider: {
        "sankey-chart": {
          "i18nStrings.nodeAriaRoleDescription": "provider node",
          "i18nStrings.linkAriaRoleDescription": "provider link",
        },
      },
    });

    focusApplication();
    keyDown(KeyCode.right);

    expect(describeFocusedElement()).toBe("button:provider link Visitors - Signups, 40. Flow");
  });

  test("passes ariaDescription to the Highcharts accessibility description", () => {
    renderSankeyChart({
      highcharts,
      series,
      ariaLabel: "Visitor flow",
      ariaDescription: "Where visitors go after landing",
    });

    const chart = highcharts.charts.filter((chart) => !!chart).slice(-1)[0]!;

    expect(chart.options.accessibility?.description).toBe("Where visitors go after landing");
  });
});
