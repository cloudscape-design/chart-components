// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: Apache-2.0

import { MIN_ZOOM_POINTS } from "./zoom-utils";

interface InactiveMode {
  type: "inactive";
}

interface PendingFirstInputMode {
  type: "pendingFirstInput";
  cursorIndex: number;
}

interface PendingSecondInputMode {
  type: "pendingSecondInput";
  startIndex: number;
  startIsGroup?: boolean;
  cursorIndex: number;
}

export type ZoomMode = InactiveMode | PendingFirstInputMode | PendingSecondInputMode;

type ActiveZoomMode = PendingFirstInputMode | PendingSecondInputMode;

export interface ZoomPress {
  pointerType: string;
  clientX: number;
  clientY: number;
  startIndex: number;
  currentIndex: number;
  dragging: boolean;
}

export interface ZoomState {
  mode: ZoomMode;
  press: null | ZoomPress;
}

const INACTIVE_MODE: ZoomMode = { type: "inactive" };

export const INACTIVE_ZOOM_STATE: ZoomState = { mode: INACTIVE_MODE, press: null };

export const DRAG_THRESHOLD_PX = 10;

export type ZoomEvent =
  | { type: "enter" }
  | { type: "cancel"; reason: ZoomCancelReason }
  | { type: "move"; index: number }
  | { type: "commit" }
  | { type: "pressStart"; pointerType: string; clientX: number; clientY: number; index: number }
  | { type: "pressMove"; clientX: number; clientY: number; index: number }
  | { type: "pressEnd"; index: number }
  | { type: "pressCancel" }
  | { type: "rendered"; stopMapper: ZoomStopMapper; pointMapper: ZoomStopMapper };

export interface ZoomStopMapper {
  nearest(index: number): number;
  exact(index: number): null | number;
}

export type ZoomCancelReason = "escape" | "toggle" | "blur" | "noStops";

export type ZoomFocusTarget = "cursor" | "zoomButton" | "resetButton";

export type ZoomAnnouncement =
  | { type: "zoomModeEntered"; index: number }
  | { type: "startPointSet"; index: number }
  | { type: "zoomModeExited" };

export type ZoomEffect =
  | { type: "announce"; announcement: ZoomAnnouncement }
  | { type: "focus"; target: ZoomFocusTarget }
  | { type: "applyZoom"; fromIndex: number; toIndex: number }
  | { type: "dragStart" };

export interface ZoomTransition {
  state: ZoomState;
  effects: readonly ZoomEffect[];
}

export interface ZoomContext {
  valuesCount: number;
  stopsBetweenPoints: boolean;
}

interface ModeTransition {
  mode: ZoomMode;
  effects: readonly ZoomEffect[];
}

export function zoomReducer(state: ZoomState, event: ZoomEvent, context: ZoomContext): ZoomTransition {
  const { valuesCount } = context;
  switch (event.type) {
    case "enter":
      return state.mode.type === "inactive" ? update(state, enter(state.mode, context), null) : unchanged(state);
    case "cancel":
      return state.mode.type === "inactive"
        ? unchanged(state)
        : update(state, cancel(event.reason), event.reason === "blur" ? state.press : null);
    case "move":
      return state.mode.type === "inactive" || state.press
        ? unchanged(state)
        : update(state, move(state.mode, event.index, valuesCount));
    case "commit":
      return state.mode.type === "inactive" || state.press
        ? unchanged(state)
        : update(state, commit(state.mode, context));
    case "pressStart":
      return update(state, modeOnly(state.mode), {
        pointerType: event.pointerType,
        clientX: event.clientX,
        clientY: event.clientY,
        startIndex: event.index,
        currentIndex: event.index,
        dragging: false,
      });
    case "pressMove":
      return pressMove(state, event.clientX, event.clientY, event.index);
    case "pressEnd":
      return pressEnd(state, event.index, context);
    case "pressCancel":
      return state.press ? update(state, modeOnly(state.mode), null) : unchanged(state);
    case "rendered":
      return rendered(state, event, context);
  }
}

function enter(mode: InactiveMode, context: ZoomContext): ModeTransition {
  if (!canZoomInto(getPointsCount(context))) {
    return modeOnly(mode);
  }
  return {
    mode: { type: "pendingFirstInput", cursorIndex: 0 },
    effects: [
      { type: "announce", announcement: { type: "zoomModeEntered", index: 0 } },
      { type: "focus", target: "cursor" },
    ],
  };
}

// Focus returns to the Zoom button, unless the user left zoom mode by moving the focus away.
function cancel(reason: ZoomCancelReason): ModeTransition {
  const effects: ZoomEffect[] = [{ type: "announce", announcement: { type: "zoomModeExited" } }];
  if (reason !== "blur") {
    effects.push({ type: "focus", target: "zoomButton" });
  }
  return { mode: INACTIVE_MODE, effects };
}

function move(mode: ActiveZoomMode, index: number, valuesCount: number): ModeTransition {
  const cursorIndex = Math.min(Math.max(index, 0), valuesCount - 1);
  return modeOnly(cursorIndex === mode.cursorIndex ? mode : { ...mode, cursorIndex });
}

function commit(mode: ActiveZoomMode, context: ZoomContext, startIsGroup = false): ModeTransition {
  if (mode.type === "pendingFirstInput") {
    const startIndex = mode.cursorIndex;
    return {
      mode: startIsGroup
        ? { type: "pendingSecondInput", startIndex, startIsGroup, cursorIndex: startIndex }
        : { type: "pendingSecondInput", startIndex, cursorIndex: startIndex },
      effects: [{ type: "announce", announcement: { type: "startPointSet", index: mode.cursorIndex } }],
    };
  }
  const anchorIndex = getAnchorIndex(mode);
  if (!isZoomableRange(anchorIndex, mode.cursorIndex, context)) {
    return { mode, effects: [{ type: "announce", announcement: { type: "startPointSet", index: mode.startIndex } }] };
  }
  return {
    mode: INACTIVE_MODE,
    effects: [
      { type: "applyZoom", fromIndex: anchorIndex, toIndex: mode.cursorIndex },
      { type: "focus", target: "resetButton" },
    ],
  };
}

function select(mode: ZoomMode, fromIndex: number, toIndex: number, context: ZoomContext): ModeTransition {
  if (!isZoomableRange(fromIndex, toIndex, context)) {
    return modeOnly(mode);
  }
  const effects: ZoomEffect[] = [{ type: "applyZoom", fromIndex, toIndex }];
  if (mode.type !== "inactive") {
    effects.push({ type: "focus", target: "resetButton" });
  }
  return { mode: INACTIVE_MODE, effects };
}

function pressMove(state: ZoomState, clientX: number, clientY: number, index: number): ZoomTransition {
  const press = state.press;
  if (!press) {
    return unchanged(state);
  }
  if (!press.dragging && Math.hypot(clientX - press.clientX, clientY - press.clientY) < DRAG_THRESHOLD_PX) {
    return unchanged(state);
  }
  if (press.dragging && press.currentIndex === index) {
    return unchanged(state);
  }
  const effects: readonly ZoomEffect[] = press.dragging ? NO_EFFECTS : [{ type: "dragStart" }];
  return update(state, { mode: state.mode, effects }, { ...press, currentIndex: index, dragging: true });
}

function pressEnd(state: ZoomState, index: number, context: ZoomContext): ZoomTransition {
  const press = state.press;
  if (!press) {
    return unchanged(state);
  }
  if (press.dragging) {
    const [fromIndex, toIndex] = getPressStops({ ...press, currentIndex: index }, context);
    return update(state, select(state.mode, fromIndex, toIndex, context), null);
  }
  if (state.mode.type === "inactive") {
    return update(state, modeOnly(state.mode), null);
  }
  const moved = move(state.mode, getStopAtPoint(state.mode, press.startIndex, context), context.valuesCount);
  const committed = commit(moved.mode as ActiveZoomMode, context, context.stopsBetweenPoints);
  return update(state, { mode: committed.mode, effects: [...moved.effects, ...committed.effects] }, null);
}

function rendered(
  state: ZoomState,
  { stopMapper, pointMapper }: { stopMapper: ZoomStopMapper; pointMapper: ZoomStopMapper },
  { valuesCount, stopsBetweenPoints }: ZoomContext,
): ZoomTransition {
  const press =
    state.press && valuesCount > 0
      ? {
          ...state.press,
          startIndex: pointMapper.nearest(state.press.startIndex),
          currentIndex: pointMapper.nearest(state.press.currentIndex),
        }
      : null;
  if (state.mode.type === "inactive") {
    return state.press ? update(state, modeOnly(state.mode), press) : unchanged(state);
  }
  if (valuesCount === 0) {
    return update(state, cancel("noStops"), null);
  }
  const cursorIndex = stopMapper.nearest(state.mode.cursorIndex);
  if (state.mode.type !== "pendingSecondInput") {
    return update(state, modeOnly({ type: "pendingFirstInput", cursorIndex }), press);
  }
  const startMapper = state.mode.startIsGroup ? pointMapper : stopMapper;
  const startIndex = startMapper.exact(state.mode.startIndex);
  const startIsGroup = !!state.mode.startIsGroup && stopsBetweenPoints;
  const mode: ZoomMode =
    startIndex === null
      ? { type: "pendingFirstInput", cursorIndex }
      : startIsGroup
        ? { type: "pendingSecondInput", startIndex, startIsGroup, cursorIndex }
        : { type: "pendingSecondInput", startIndex, cursorIndex };
  return update(state, modeOnly(mode), press);
}

function isZoomableRange(fromIndex: number, toIndex: number, { stopsBetweenPoints }: ZoomContext): boolean {
  return Math.abs(toIndex - fromIndex) + (stopsBetweenPoints ? 0 : 1) >= MIN_ZOOM_POINTS;
}

function getPointsCount({ valuesCount, stopsBetweenPoints }: ZoomContext): number {
  return stopsBetweenPoints ? valuesCount - 1 : valuesCount;
}

export function getSelectionStops(
  { mode, press }: ZoomState,
  context: ZoomContext,
): null | { anchorIndex: null | number; cursorIndex: number } {
  if (press?.dragging) {
    const [anchorIndex, cursorIndex] = getPressStops(press, context);
    return { anchorIndex, cursorIndex };
  }
  if (mode.type === "inactive") {
    return null;
  }
  return {
    anchorIndex: mode.type === "pendingSecondInput" ? getAnchorIndex(mode) : null,
    cursorIndex: mode.cursorIndex,
  };
}

function getPressStops(
  { startIndex, currentIndex }: Pick<ZoomPress, "startIndex" | "currentIndex">,
  { stopsBetweenPoints }: ZoomContext,
): [number, number] {
  if (!stopsBetweenPoints) {
    return [startIndex, currentIndex];
  }
  return currentIndex >= startIndex ? [startIndex, currentIndex + 1] : [startIndex + 1, currentIndex];
}

function getAnchorIndex({ startIndex, startIsGroup, cursorIndex }: PendingSecondInputMode): number {
  return startIsGroup && cursorIndex <= startIndex ? startIndex + 1 : startIndex;
}

export function getStopAtPoint(mode: ZoomMode, index: number, context: ZoomContext): number {
  return mode.type === "pendingSecondInput"
    ? getPressStops({ startIndex: mode.startIndex, currentIndex: index }, context)[1]
    : index;
}

function modeOnly(mode: ZoomMode): ModeTransition {
  return { mode, effects: NO_EFFECTS };
}

function update(state: ZoomState, next: ModeTransition, nextPress = state.press): ZoomTransition {
  if (next.mode === state.mode && nextPress === state.press) {
    return { state, effects: next.effects };
  }
  return { state: { mode: next.mode, press: nextPress }, effects: next.effects };
}

function unchanged(state: ZoomState): ZoomTransition {
  return { state, effects: NO_EFFECTS };
}

const NO_EFFECTS: readonly ZoomEffect[] = [];

export function canZoomInto(valuesCount: number): boolean {
  return valuesCount > MIN_ZOOM_POINTS;
}

export function isZooming(state: ZoomState): boolean {
  return state.mode.type !== "inactive";
}
