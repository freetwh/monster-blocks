# 六件玩具

位图来自内置的 OpenAI ImageGen。六个玩具在同一张 1536 × 1024 透明图集中生成，未使用外部参考图。用 FFmpeg 读取透明度边界，再用 libwebp 的 `cwebp -m 6 -q 94 -crop x y w h` 导出。每件玩具边缘保留约 2 像素透明余量，投影由场景单独绘制。

| 文件 | 图集起点 x, y | 宽 × 高 |
| --- | --- | --- |
| red.webp | 42, 37 | 419 × 427 |
| blue.webp | 526, 99 | 486 × 336 |
| star.webp | 1047, 26 | 462 × 448 |
| ball.webp | 34, 539 | 444 × 452 |
| wheel.webp | 527, 522 | 483 × 481 |
| rocket.webp | 1073, 514 | 401 × 493 |

## 生成提示词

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
