// One import path for the shared layer.
//
// The handoff's rule: shared parts, not shared screens. Every product
// draws from here, and what each component is handed differs — the
// portal's card shows a price, the workspace's shows landed cost and
// margin. The shape is the same; the data is not.

export { Button, Chip, SegmentedControl, Switch, FieldShell, EmptyState } from "./Controls";
export { Panel, PanelHeader, StatTile, ActionRow, Toolbar } from "./Surfaces";
export { RowMenu, ROW_MENU_ITEM } from "./RowMenu";
export { StageBar, StagePill, ProductCard, ProductPreview } from "./Product";
export type { CardNumber, StageFlags } from "./Product";
