# Route Six field guide

Players use the guide next to their game in normal room light. Keep one calm
surface: light in the light theme, dark grey in the dark theme. Group content
with space and tone. Do not use divider lines, eyebrow labels, hero text, or
decorative stamps.

Keep the visible planner copy short. Put search descriptions in page metadata
and agent summaries in separate text files.

## Colour

Define colours in OKLCH. In the light theme, keep the content surfaces white
and neutral grey. Use a dark, strong colour from the selected game for the
header, primary actions, and current selections. Show the field guide icon and
header text in white. Mark the active planner with a white background and dark
text. Keep hover and focus states clear on the dark header. Pair each status
colour with a name and an icon. Type colours come only from the type logos.

Follow the system colour scheme until the player presses the theme button in
the header. The button switches between light and dark; the browser keeps that
choice. The dark tokens live in
one `:root[data-theme="dark"]` block, and an inline script in `index.html`
sets `data-theme` before the first paint. Each game sets only a hue and a chroma. The
stylesheet sets the lightness for each theme. In the dark theme, keep the
surfaces neutral grey, from oklch 0.17 for the page to 0.29 for tile hover.
Keep the header and primary actions in the dark game colour with white text.
The header sits one step darker (lightness 0.37) than primary actions (0.45),
because it is the largest accent area.
Use a light tone of the game colour (lightness 0.8) for links, focus,
selection lines, pressed chips, selected segments, checked boxes, switches that are on, and text
selection, with dark text on it. Mark the active planner with a near-white
background and dark game-colour text, as in the light theme. Make hover on primary actions
lighter, not darker. Use light status colours on dark tint surfaces. In the
defense chart, give the strongest effect the brightest mark. Dark sprite areas
mix both type colours with the dark surface, as in the light theme. Do not use drop
shadows on page surfaces in dark mode; use a thin light ring. Only floating layers
such as menus and dialogs cast a shadow. Show the 2× and 4× weakness multipliers in the details
dialog with the defense chart colours. PNG exports stay light.
In the type filter, unselected types turn grey while a type is selected; the selected
types keep their colour and a thin ring.

## Type

Use Segoe UI Variable or Segoe UI with a system font fallback. Use one family
with weights 400, 600, and 700. Do not set text below 13 pixels. Use tabular
numbers for counts and Dex numbers. Inputs use 16 pixels on narrow screens.

## Identity

- Route Six is the working name. Its mark draws a six with a route and six
  points, one for each team slot (`public/route-six.svg`). Use the same mark
  in the footer and browser icon. Keep the mark white in the header.
- The footer links the public GitHub repository with one round pill button.
  It has a soft tint and ring in the game colour. On hover, its text turns to
  the game colour and it lifts a little; it does not lift under reduced motion.
  On phones it shows only the GitHub logo, next to the Route Six name. The
  footer does not link the site to itself.
- The header is one compact row on wide screens: name and mark, planner
  controls, game control, theme button. Below 60rem, the planner controls move
  to a second row with equal widths. Show the description of each view only as
  a tooltip. Show the selected game's official logo (`public/games/`) on a
  darker surface with a Change game hint. On phones, the game control shows
  only the logo, its name stays available to assistive technology, and the
  planner controls have no icons. Group the game menu by generation. Mark games
  without reviewed local data as planned.
- The theme button is one square, icon-only toggle at the end of the first
  header row, in the same darker surface as the game control. It shows the
  theme a press selects: a moon in the light theme, a sun in the dark theme.
  Its name and state stay available to assistive technology.
- Each of Emerald's 17 types has a round logo (`public/types/`, MIT licence).
  Slots and catalogue cards show the logo alone. The name stays available as a
  tooltip and to assistive technology. The details dialog and the type
  analysis keeps the name in the chart description and tooltip.
- Pokémon appear as pixel sprites from the Emerald image set.

## Layout

Keep the catalogue in the first view. At 1366 by 844 pixels, both planners show
catalogue cards without scrolling. At 390 by 844 pixels, they show at least two
full rows of three cards. This applies to an empty team.

Put the Filters button next to the search field. Its controls open below the
search and type controls, and the button shows how many are active. On phones,
the Add button on a card shows a small circle but keeps its full touch area.

Cards share one action style: a round button over the top right corner. Add and
Swap on catalogue cards and Remove on team slots use the same size and position.
Do not clip or contain a card, because its action, the Added label, and the sprite
animation reach past its edge.

Show the name of the current team in a menu button beside Copy link and Export. On
phones, the button has its own row below the title. The menu lists the saved teams
and saves the current team under a new name. Use "Copy" only for the link. A shared
link shows a tinted preview note with Save as my team at every width.

The Team Planner shows team slots, type analysis, and a simple catalogue.
Keep progress settings, access status, sources, and level limits in the
Progress Planner. Start the Progress Planner at Victory Road with the Current
progress target. Keep the team and progress settings when the view changes.
The browser keeps the plan between visits. Put Copy link before the PNG export
in the page heading; on phones it shows only its icon. Hide the PNG export while
the team is empty. In the Team Planner, also hide Copy link then. When a saved plan or a
plan link cannot open, show one short notice above the planner.

Show Progress Planner settings in a top bar below the page heading and before
the team slots and catalogue. On phones, one button shows the current settings
in short and opens the controls below it. Both modes use the full
content width. Use only the eight Gym checkpoints, then Victory Road, in one
flat list for every game. If a game has no Victory Road milestone, show only
its eight Gyms. Start at Victory Road when it exists; otherwise start at Gym 8.
Show each Gym's badge number, type, and leader. Do not use menu groups. Use a
custom progress dropdown with type icons, a clear Gym number, and a second line
for the leader and type. Mark the selected row with a check. One selected point
sets current or goal progress.

Show six slots in one row on wide screens and three per row on medium screens.
Each slot has the anatomy of a catalogue card: a sprite area, the name and types on
one row, and the access status below. Keep empty slots visible and mark each
slot with its number. A tile has one main control that opens the details.
Filled slots have one Remove control. Empty slots have one Add control.
Give each filled slot and the details dialog header a soft sprite area in the
Pokémon's type colours. Blend two colours for two types. Show Remove on hover
and keyboard focus, and keep it visible on touch screens. Empty slots keep the
height of a filled Team Planner slot. In slot status lines, Available now uses
muted text with a green icon; later and blocked states keep their colour.
Give each slot that a team warning affects an amber surface and ring. Slots in a
shared conflict also show Team conflict with a warning icon. Available later is a
normal state and gets no ring.

On phones, show the six slots as circles in one sticky row with a button that
opens the full editor below them. A filled circle opens the editor at its slot. An
empty circle starts the choice for that slot. Affected circles show the amber ring
and a small icon. The editor lists one slot per row with Remove, types, and access
status, then the team warnings. Escape, a tap outside, or a slot choice closes it.
Dialogs that open from the editor keep it open.

When the full team row scrolls above the viewport, show a full-width team bar
at the top, except on phones, where the sticky circles stay. Center six small 4:3
cards in one row. Keep the row narrower than the page on wide screens. Split the upper area 60/40: sprite on the left, type logos on
the right. Show the name below. Keep empty cards with a question mark and Add
control. Show Remove on hover and keyboard focus, and keep it visible on touch
screens. Keep search and keyboard focus below the bar.

Keep the type analysis closed at first. Its one-row summary shows the icons of
shared weaknesses and the coverage count. Do not show it for an empty team.
Combine weaknesses, resistances, and immunities in one compact defense chart.
Show six marks per attack type, one per team member. Use distinct symbols and
colours with a short legend. Print the damage multiplier in each mark (4, 2, ½,
¼, 0) and leave neutral marks blank. Give 4× marks a darker red. Tint an attack type when more members are
weak to it than resist it. Keep attack coverage as a compact type strip.
Fade uncovered types and give them a dashed ring, so grey types stay clear.

Both catalogues use type logos and a search field. The Progress Planner also
uses status chips that show their counts. Sort regional Pokédex species first
in regional order. Then show the remaining species in National Dex order.
Group headings name the Dex. Cards show only the number and keep the Dex
name for assistive technology and the tooltip.
Use native radio inputs, checkboxes, details, and a dialog. Use the Radix Select
primitive for the progress dropdown's keyboard access and focus handling.
Build the level limit as a switch.
Whole-game planning in the Progress Planner shows every obtainable species,
including future sources. Keep source filters out of both catalogues.
Keep acquisition paths in the Progress Planner details dialog.

Catalogue cards use the content surface with a soft ring, like the team
slots, and lift on hover.
Show nine catalogue cards per row in the Team Planner and six in the Progress
Planner on wide screens. Use fewer columns on small screens. Show all matching
species in one grid without page controls. On small screens, let players choose two, three, or four columns.
Show Add on hover and keyboard focus in both catalogues, and keep it visible on
touch screens. Hide Add when the team is full. Team cards open details when selected. Use a small sprite movement on hover
and focus. Place the types at the bottom right. Show Add over the top right
corner on hover and keyboard focus. Keep Add visible on touch screens.
Progress cards combine access status and source in one statement on wide screens.
Write the source as short facts joined by a middle dot (Evolve Treecko · Lv. 16), so it fits one
line on a card. When a card is too narrow, break between facts first and never let text run past the card.
When a Progress card is too narrow for the name and types on one row, center the
name above the types.
On small screens, use three columns by default and large sprites. Put the name
and type icon on one row below the sprite in both catalogues. Use a split icon
for two types. Keep locations
and evolution requirements in details. Show short access labels only when the
visible results contain different access states.

## PNG exports

PNG exports use a separate poster layout. They do not change the page layout.
After a download, the export button shows a green check for two seconds. Do not
show a text message for success; keep a visible message for errors only.
Use three columns and export at 2400 pixels wide. Give each Pokémon a large
pixel sprite. In Progress exports, use a type-colored image area with large
type symbols in the background. For two types, split the color area diagonally into equal areas.
Fit each complete type symbol within its area. Keep the name,
Dex number, slot number, and type names readable above that background.
Progress exports do not repeat type symbols in small circles. Use the selected game's
logo with a large, clear team title. Team exports use “My Pokémon team” and a
short description of the type chart. Progress exports use “My playthrough
team”. In Progress exports, show the selected
point and level limit. Do not repeat the game name or the current target label.

In Progress exports, place location and evolution details below each image
area on the plain sheet. Use two aligned rows of three. Give all six image
areas the same height. Align the location and evolution sections within each
row. Prefer an earlier valid acquisition path to a simpler late catch. Put
other encounter options in one section below the team. Label each group with
its original slot number and Pokémon name. Show each
place once and at most two extra places per member. Give the remaining count
and point to the planner for the full list. Keep evolution requirements,
conditions, and team warnings. Wrap long names and text. Keep empty slots visible.
Use larger, darker detail text and keep image panels compact without reducing
sprite size. Put the location on its own line in the extra-location section.
If an extra catch needs evolution steps absent from the main chain, show those
steps once below its printed locations, with their requirements.

In Team exports, place the six image areas above the defense and coverage
charts. Keep the chart symbols and their text legend.
Use neutral card surfaces with a subtle dot pattern. Put the sprite beside
a transparent base stat chart. Print the highest values in red, without a
badge. Keep every tied highest value red. State “Base stats” once below the
title. Use the selected game's reviewed stats and a fixed 0–255 chart range.
Generation I uses one Special axis; later games use six axes. Do not print
scale values. Show small type icons with names below the Pokémon name.
Fit visible sprite pixels inside their reserved area. Wrap long form names
and enlarge all cards equally when they need more space. Keep empty slots.
These card changes apply only to Team PNG exports.
Put “Made with Route Six” below the notes in both exports. Print the public
site address below the credit when `VITE_SITE_URL` is set.

## Motion and access

Keep transitions short and limited to state changes. Respect reduced motion.
Keep visible focus. Support narrow screens down to 320 pixels without
horizontal page scrolling.

The Progress Planner shows a Team timeline below the team access status once the
team has a member. It is one route with a point for each progress checkpoint.
Gym routes run across wide screens and down narrow screens; longer Alola routes
use two columns. Show the team size at each point as filled marks and a count.
Place each member at its earliest proven milestone and name that milestone. A
change on a detour also waits for the level limit of its checkpoint. If a
member joins before its evolution, show the joining Pokémon first and the chosen
Pokémon at its own point with the evolution requirement. Pair Joins late and Detour with an icon. Late means
that half of the checkpoints or more pass first. A detour is a stop that the
main route does not require. List members without a compatible route below the
timeline with a short reason. The panel starts closed, with the summary visible,
so the catalogue stays near the team. The route line is a data mark, not a divider.
