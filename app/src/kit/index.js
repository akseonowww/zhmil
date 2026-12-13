/*
 * UI-кит сайта. Импортируй всё отсюда: import { Btn, PosterTile, Row } from "../kit";
 * Витрина всех компонентов — страница /app/kit (src/pages/Kit.jsx).
 */
export { color, md, font, radius, motion, typeColor, typeLabel } from "./tokens.js";
export { Btn, IconBtn, Segmented, Switch, StarRating, SectionLabel, DisplayTitle, Surface, Field, SearchField, LinksDropdown, Loader, EmptyState, Column, InlineGrid, InlinePanel } from "./base.jsx";
export { LinkIcon, LinkRow, Rating, TypeRibbon, PosterTile, StreamTile, streamSummary, ColoredTitle, FocusTitle, GenreTile, PersonChip, PlaylistTile, StreamerAvatar, Row, ZhLogo, ZhMark, ScoreBadge } from "./media.jsx";
export { TopTile, FranchiseTile, ChronoTile, MediaCounts, SourceChips, Grain } from "./cards.jsx";
export { Presence } from "./presence.jsx";
export { TgMedia, DecorPattern, DecorCover, DecorHead, DecorTitle, AuctionBackdrop, useTgMap, stillOf } from "./decor.jsx";
export { BrandIcon, brandOf } from "./brand.jsx";
