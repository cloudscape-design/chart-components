// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { scrollIntoViewNearestContainer } from "../../../../lib/components/internal/utils/dom";

// JSDOM does not implement Element.scrollTo, and scrollIntoViewNearestContainer is a no-op without it.
const scrollTo = vi.fn();

function mockRect(element: HTMLElement, top: number, height: number) {
  element.getBoundingClientRect = () => ({ top, bottom: top + height, height }) as DOMRect;
}

// JSDOM computes no default for overflow or position, so every element sets both explicitly.
function div(id: string, overflow: string, position: string, child?: HTMLElement) {
  const element = document.createElement("div");
  element.id = id;
  element.style.overflow = overflow;
  element.style.position = position;
  if (child) {
    element.appendChild(child);
  }
  return element;
}

// Renders "target" inside "inner", inside "wrapper", inside "outer". By default only "outer" is a scroll container.
function render({
  outerOverflow = "auto",
  wrapperPosition = "static",
  innerOverflow = "visible",
}: {
  outerOverflow?: string;
  wrapperPosition?: string;
  innerOverflow?: string;
}) {
  const target = div("target", "visible", "static");
  const inner = div("inner", innerOverflow, "static", target);
  const outer = div("outer", outerOverflow, "static", div("wrapper", "visible", wrapperPosition, inner));
  document.body.appendChild(outer);
  return { outer, inner, target };
}

function scrolledElements() {
  return scrollTo.mock.contexts.map((element) => (element as HTMLElement).id);
}

beforeEach(() => {
  HTMLElement.prototype.scrollTo = scrollTo;
});

afterEach(() => {
  scrollTo.mockReset();
  delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
  document.body.replaceChildren();
});

describe("scrollIntoViewNearestContainer", () => {
  test("scrolls the nearest in-flow scroll container, centering the element", () => {
    const { outer, target } = render({});
    mockRect(outer, 100, 400);
    mockRect(target, 900, 20);

    scrollIntoViewNearestContainer(target, { behavior: "smooth", scrollMode: "always" });

    expect(scrolledElements()).toEqual(["outer"]);
    // 900 (element) + 0 (scrollTop) - 100 (container) - (400 / 2 - 20 / 2) = 610
    expect(scrollTo).toHaveBeenCalledWith({ top: 610, behavior: "smooth", scrollMode: "always" });
  });

  test.each(["absolute", "fixed"])(
    "does not scroll a container outside of a `position: %s` ancestor",
    (wrapperPosition) => {
      const { target } = render({ wrapperPosition });

      scrollIntoViewNearestContainer(target, { behavior: "smooth", scrollMode: "always" });

      expect(scrollTo).not.toHaveBeenCalled();
    },
  );

  test.each(["absolute", "fixed"])("scrolls a container inside of a `position: %s` ancestor", (wrapperPosition) => {
    const { inner, target } = render({ wrapperPosition, innerOverflow: "auto" });
    mockRect(inner, 100, 200);
    mockRect(target, 400, 20);

    scrollIntoViewNearestContainer(target, { behavior: "smooth", scrollMode: "always" });

    expect(scrolledElements()).toEqual(["inner"]);
    // 400 (element) + 0 (scrollTop) - 100 (container) - (200 / 2 - 20 / 2) = 210
    expect(scrollTo).toHaveBeenCalledWith({ top: 210, behavior: "smooth", scrollMode: "always" });
  });

  test("does not scroll when there is no scroll container", () => {
    const { target } = render({ outerOverflow: "visible" });

    scrollIntoViewNearestContainer(target, { scrollMode: "always" });

    expect(scrollTo).not.toHaveBeenCalled();
  });

  test("does not scroll in if-needed mode when the element is already visible", () => {
    const { outer, target } = render({});
    mockRect(outer, 100, 400);
    mockRect(target, 200, 20);

    scrollIntoViewNearestContainer(target, { scrollMode: "if-needed" });

    expect(scrollTo).not.toHaveBeenCalled();
  });
});
