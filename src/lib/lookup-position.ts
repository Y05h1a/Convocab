export type LookupAnchor = {
  left: number;
  top: number;
  width: number;
  height: number;
};
export type PanelPoint = { left: number; top: number };
export type PanelViewport = LookupAnchor;
type PanelSize = { width: number; height: number };
export const LOOKUP_MARGIN = 12;

export function clampLookupPosition(
  point: PanelPoint,
  size: PanelSize,
  viewport: PanelViewport,
): PanelPoint {
  const minLeft = viewport.left + LOOKUP_MARGIN;
  const minTop = viewport.top + LOOKUP_MARGIN;
  return {
    left: Math.max(
      minLeft,
      Math.min(
        point.left,
        viewport.left + viewport.width - size.width - LOOKUP_MARGIN,
      ),
    ),
    top: Math.max(
      minTop,
      Math.min(
        point.top,
        viewport.top + viewport.height - size.height - LOOKUP_MARGIN,
      ),
    ),
  };
}

export function placeLookupPanel(
  anchor: LookupAnchor | null,
  size: PanelSize,
  viewport: PanelViewport,
): PanelPoint {
  if (!anchor)
    return clampLookupPosition(
      {
        left: viewport.left + (viewport.width - size.width) / 2,
        top: viewport.top + (viewport.height - size.height) / 2,
      },
      size,
      viewport,
    );
  const above = anchor.top - size.height - LOOKUP_MARGIN;
  const below = anchor.top + anchor.height + LOOKUP_MARGIN;
  const fitsAbove = above >= viewport.top + LOOKUP_MARGIN;
  const fitsBelow =
    below + size.height <= viewport.top + viewport.height - LOOKUP_MARGIN;
  const moreRoomAbove =
    anchor.top - viewport.top >
    viewport.top + viewport.height - anchor.top - anchor.height;
  return clampLookupPosition(
    {
      left: anchor.left + anchor.width / 2 - size.width / 2,
      top: fitsAbove || (!fitsBelow && moreRoomAbove) ? above : below,
    },
    size,
    viewport,
  );
}
