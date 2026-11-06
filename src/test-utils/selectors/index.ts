// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { ElementWrapper } from "@cloudscape-design/test-utils-core/selectors";
import { appendSelector } from "@cloudscape-design/test-utils-core/utils";

export { ElementWrapper };

import CartesianChartWrapper from "./cartesian-chart";
import PieChartWrapper from "./pie-chart";
import SankeyChartWrapper from "./sankey-chart";

export { CartesianChartWrapper, PieChartWrapper, SankeyChartWrapper };

declare module "@cloudscape-design/test-utils-core/dist/selectors" {
  interface ElementWrapper {
    /**
     * Returns the wrapper of the first cartesian chart that matches the specified CSS selector.
     * If no CSS selector is specified, returns the wrapper of the first cartesian chart.
     * If no matching chart is found, returns `null`.
     *
     * @param {string} [selector] CSS Selector
     * @returns {CartesianChartWrapper | null}
     */
    findCartesianHighcharts(selector?: string): CartesianChartWrapper;
    /**
     * Returns the wrapper of the first pie chart that matches the specified CSS selector.
     * If no CSS selector is specified, returns the wrapper of the first pie chart.
     * If no matching chart is found, returns `null`.
     *
     * @param {string} [selector] CSS Selector
     * @returns {PieChartWrapper | null}
     */
    findPieHighcharts(selector?: string): PieChartWrapper;
    /**
     * Returns the wrapper of the first sankey chart that matches the specified CSS selector.
     * If no CSS selector is specified, returns the wrapper of the first sankey chart.
     * If no matching chart is found, returns `null`.
     *
     * @param {string} [selector] CSS Selector
     * @returns {SankeyChartWrapper | null}
     */
    findSankeyHighcharts(selector?: string): SankeyChartWrapper;
    /**
     * Returns an array of cartesian chart wrappers that matches the specified CSS selector.
     * If no CSS selector is specified, returns all cartesian charts inside the current wrapper.
     * If no matching chart is found, returns an empty array.
     *
     * @param {string} [selector] CSS Selector
     * @returns {CartesianChartWrapper[]}
     */
    findAllCartesianHighcharts(selector?: string): MultiElementWrapper<CartesianChartWrapper>;
    /**
     * Returns an array of pie chart wrappers that matches the specified CSS selector.
     * If no CSS selector is specified, returns all pie charts inside the current wrapper.
     * If no matching chart is found, returns an empty array.
     *
     * @param {string} [selector] CSS Selector
     * @returns {PieChartWrapper[]}
     */
    findAllPieHighcharts(selector?: string): MultiElementWrapper<PieChartWrapper>;
    /**
     * Returns an array of sankey chart wrappers that matches the specified CSS selector.
     * If no CSS selector is specified, returns all sankey charts inside the current wrapper.
     * If no matching chart is found, returns an empty array.
     *
     * @param {string} [selector] CSS Selector
     * @returns {SankeyChartWrapper[]}
     */
    findAllSankeyHighcharts(selector?: string): MultiElementWrapper<SankeyChartWrapper>;
  }
}

ElementWrapper.prototype.findCartesianHighcharts = function (selector) {
  return this.findComponent(getComponentSelector(CartesianChartWrapper, selector), CartesianChartWrapper);
};
ElementWrapper.prototype.findPieHighcharts = function (selector) {
  return this.findComponent(getComponentSelector(PieChartWrapper, selector), PieChartWrapper);
};
ElementWrapper.prototype.findSankeyHighcharts = function (selector) {
  return this.findComponent(getComponentSelector(SankeyChartWrapper, selector), SankeyChartWrapper);
};
ElementWrapper.prototype.findAllCartesianHighcharts = function (selector) {
  return this.findAllComponents(CartesianChartWrapper, selector);
};
ElementWrapper.prototype.findAllPieHighcharts = function (selector) {
  return this.findAllComponents(PieChartWrapper, selector);
};
ElementWrapper.prototype.findAllSankeyHighcharts = function (selector) {
  return this.findAllComponents(SankeyChartWrapper, selector);
};

function getComponentSelector(wrapper: { rootSelector: string }, selector?: string) {
  return selector ? appendSelector(selector, `.${wrapper.rootSelector}`) : `.${wrapper.rootSelector}`;
}

export default function wrapper(root: string = "body") {
  return new ElementWrapper(root);
}
