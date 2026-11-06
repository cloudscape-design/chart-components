// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { ElementWrapper } from "@cloudscape-design/test-utils-core/dom";

import BaseChartWrapper from "../internal/base";

import testClasses from "../../../sankey-chart/test-classes/styles.selectors.js";

export default class SankeyChartWrapper extends BaseChartWrapper {
  static rootSelector: string = testClasses.root;

  /**
   * Finds node elements. Use this to assert the number of visible nodes.
   */
  public findNodes(): Array<ElementWrapper> {
    return this.findAllByClassName("highcharts-node");
  }

  /**
   * Finds link elements. Use this to assert the number of visible links between nodes.
   */
  public findLinks(): Array<ElementWrapper> {
    return this.findAllByClassName("highcharts-link");
  }
}
