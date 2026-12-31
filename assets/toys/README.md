# 玩具素材

## 第一批六件玩具

位图来自内置的 OpenAI ImageGen。六个玩具在同一张 1536 × 1024 透明图集中生成，未使用外部参考图。用 FFmpeg 读取透明度边界，再用 libwebp 的 `cwebp -m 6 -q 94 -crop x y w h` 导出。每件玩具边缘保留约 2 像素透明余量，投影由场景单独绘制。

| 文件 | 图集起点 x, y | 宽 × 高 |
| --- | --- | --- |
| red.webp | 42, 37 | 419 × 427 |
| blue.webp | 526, 99 | 486 × 336 |
| star.webp | 1047, 26 | 462 × 448 |
| ball.webp | 34, 539 | 444 × 452 |
| wheel.webp | 527, 522 | 483 × 481 |
| rocket.webp | 1073, 514 | 401 × 493 |

### 生成提示词

```text
Use case: stylized-concept, six cutout toy sprites on transparent canvas. Create a single game sprite sheet, wide 3:2 aspect ratio, arranged as a precise 3-column x 2-row grid of six equally sized square cells, each containing exactly ONE separate, large, fully visible and upright toy, centered within its cell and surrounded by clear transparent padding on all four sides. No visible grid. All six objects matching in visual scale and style, each occupies roughly 85% of cell height. High-end children's picture book game artwork. Soft round painted solid toys with rich saturated colors, luminous hand-painted gouache shading on three-dimensional forms, beautiful wide rounded bevels, a little delicate wood grain on the blocks, luscious soft shiny highlights along edges, warm sunlight from upper left, ambient occlusion on object itself only. Strong simple chunky silhouettes that read well at small icon size. No dark outlines. All viewed nearly front-on, from slightly above, seeing a little of the top and one side.
TOP ROW, left to right:
1) A clean bright poppy red wooden cube block with beautifully rounded corners. Solid red, no emblem. See front, top and right side.
2) A clean bright azure blue wooden building block, same style, box shape slightly wider than tall, solid blue, no emblem. See front, top and left side.
3) A single chunky golden yellow five-pointed toy star standing upright with very rounded plump points and beautifully curved bevels.
BOTTOM ROW, left to right:
4) One spherical apple-green bouncy toy ball with a curved white stripe around it at a playful diagonal.
5) A single round toy wheel, standing upright, facing us, see just a hint of the right side, a very chunky dark navy rubber tire with rounded tread and round recessed orange-yellow hub and a smaller shiny steel peg center.
6) A chubby retro toy rocket pointing straight up, with orange-red rounded nose cone, ivory white body, red fins and a blue round porthole. No trail.
Pure transparent background. Absolutely no floor, cast shadows, ground shadows, glow, environment or other objects. No lettering, numbers, text, watermark or logos. No facial features or characters. Absolutely no touching, cropping, or overlap between objects.
```

## 第二批十件玩具

内置 OpenAI ImageGen 参考第一批六件玩具的材质与配色，生成一张 1983 × 793 透明图集。导出方式同第一批。

| 文件 | 图集起点 x, y | 宽 × 高 |
| --- | --- | --- |
| brick.webp | 36, 86 | 343 × 228 |
| triangle.webp | 426, 58 | 347 × 281 |
| window.webp | 836, 44 | 309 × 306 |
| door.webp | 1228, 24 | 314 × 341 |
| tree.webp | 1620, 28 | 321 × 344 |
| flower.webp | 58, 406 | 280 × 366 |
| light.webp | 476, 420 | 240 × 348 |
| ladder.webp | 842, 416 | 296 × 352 |
| flag.webp | 1234, 416 | 308 × 354 |
| wood.webp | 1594, 522 | 372 × 142 |

### 生成提示词

```text
Use case: stylized-concept. Deliver a new sprite sheet using reference Image 1 only as an art style and toy material guide. Replace ALL of the six toys from the reference with TEN brand new individual toys in an absolutely regular five-column by two-row grid. Wide 5:2 landscape transparent canvas. Five equal square cells per row. Ten distinct, large upright toys. One separate toy per cell centered in the square and surrounded by transparent padding on all four sides. No visible grid. All objects matching in visual scale. Occupy roughly 83% of each cell height, or 83% of cell width if wider.
Style: high-end children's picture book game artwork to match reference. Soft round painted solid wooden toys with rich saturated colors, luminous hand-painted gouache shading on three-dimensional forms, beautiful wide rounded bevels, a little delicate wood grain on the blocks, luscious soft shiny highlights along edges, warm sunlight from upper left, ambient occlusion on object itself only. Strong simple chunky silhouettes that read well at small icon size. No dark outlines. All viewed nearly front-on, from slightly above, seeing a little of the top and one side.

TOP ROW, five individual toys from left to right:
1) A clean bright yellow rectangular wooden building block, a simple box slightly wider than tall. Solid yellow, no emblem. Show front, top and right side.
2) A chunky orange triangular wooden prism building block like a roof. See a plain orange triangle from the front, see just a hint of darker orange on the right slope.
3) A toy square window with four sky-blue glass panes, cream crossbars, azure-blue outer trim. No view, no curtains.
4) A toy round-topped arched wooden door, honey-brown with vertical panels, darker brown arched frame and one round shiny gold knob.
5) A chunky toy green leafy tree, a puffy green cloud shape of round leaves with a small brown trunk.
BOTTOM ROW, five individual toys from left to right:
6) One standing toy daisy flower, bright pink rounded petals, round golden yellow center, short green stem with two green leaves. No pot.
7) A single warm golden glowing light bulb with a short blue screw base. No halo or rays.
8) An orange-brown wooden toy ladder facing us, two thick rounded wooden rails with four wide horizontal wooden steps.
9) A bright red waving pennant flag on a slim upright wooden pole, with a small round wooden base underneath. Iconic silhouette.
10) A single flat, thick, long horizontal natural wooden plank block, pale tan with wavy brown grain and one tiny knot. No nails.

Pure transparent background. Absolutely no floor, cast shadows, ground shadows, glow, environment or other objects. No lettering, numbers, text, watermark or logos. No facial features or characters. Absolutely no touching, cropping, or overlap between objects.
```

## 村庄小人和装备

`sword.webp`、`bow.webp`、`hammer.webp` 和 `shield.webp` 是手持玩具模型的透明背景渲染图。`hero-light.webp`、`hero-village.webp`、`hero-guard.webp` 和 `hero-zombie.webp` 取自对应的小人头部模型，供换装面板和积木栏使用。原始造型见 [bulb-model.js](../../bulb-model.js) 和 [village-models.js](../../village-models.js)。
