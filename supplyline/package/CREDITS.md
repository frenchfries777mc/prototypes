# 쓴 에셋과 출처 (모두 무료)

FFTT 화면에 들어간 남의 에셋을 모두 적는다. 유료 에셋은 없다.

| 에셋 | 어디에 | 만든 이 | 라이선스 | 받은 곳 |
|---|---|---|---|---|
| Microsoft Rocketbox Avatar Library: Military_Male_01, 03, 04 (모델, 노멀맵) | `View/Resources/FFTTArt/Soldiers` | Microsoft | MIT (전문은 아래) | github.com/microsoft/Microsoft-Rocketbox (커밋 0943055) |
| 위 모델의 색 텍스처 | 같은 곳 | Microsoft 원본을 FFTT 가 고침 | MIT | 위와 같음. 1024 px 로 줄이고, 디지털 위장무늬를 진영색 모직 군복(파랑/주황)으로 바꾸고, 철모·장구류는 무채색으로 바꿈 |
| Universal Animation Library (Standard, 무료판) 동작 45가지 | `View/Resources/FFTTArt/Anim/UAL1_Standard.fbx` | Quaternius | CC0 1.0 | 원 배포처 quaternius.com / quaternius.itch.io. 이 클라우드 작업 환경에서는 그 사이트가 막혀 있어, CC0 원본을 그대로 올려 둔 github.com/IAFahim/quaternius.universalAnimationLibrary.standard (커밋 8456155) 에서 받음 |
| Poly Haven 텍스처: brown_mud_02(흙), brown_mud_03(진창), burned_ground_01(탄 땅) | `View/Resources/FFTTArt/Ground` | Poly Haven (polyhaven.com) | CC0 1.0 | polyhaven.com 이 이 작업 환경에서 막혀 있어, Poly Haven 파일을 그대로 옮겨 둔 github.com/zuujis-cc0/polyhaven-textures-ground-and-terrain (커밋 66e5a39) 에서 받음. 그 저장소 목록의 SHA-256 과 맞춰 봄 |
| Poly Haven 텍스처: excavated_soil_wall(참호·물가 흙벽) | 같은 곳 | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-textures-ground-and-terrain-2 (커밋 55bd14a) |
| ambientCG 텍스처: Grass004(풀밭) | 같은 곳 | ambientCG (ambientcg.com) | CC0 1.0 | 같은 이유로 github.com/zuujis-cc0/ambientcg-materials-grass (커밋 17bf05d) 에서 받음 |
| 위 바닥 텍스처 손질 | 같은 곳 | FFTT | CC0 원본을 고침 | 1024 px, 색에 AO 를 반쯤 구워 넣음, 법선은 OpenGL(Unity) 방식 그대로. 게임에서는 평균색을 지형 색에 맞춰 칠한다 |
| Poly Haven 텍스처: white_plaster_rough_01(집 벽 회반죽) | `View/Resources/FFTTArt/Build` | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-textures-concrete-3 (커밋 77cbdc6) |
| Poly Haven 텍스처: red_brick_03(회반죽이 떨어진 자리의 벽돌) | 같은 곳 | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-textures-brick-and-block-3 (커밋 c38d10b) |
| ambientCG 텍스처: RoofingTiles006(붉은 기와) | 같은 곳 | ambientCG | CC0 1.0 | github.com/zuujis-cc0/ambientcg-materials-roofing-tiles (커밋 ba81f65) |
| Poly Haven 텍스처: old_planks_02(울타리·다리·팔레트의 판자) | `View/Resources/FFTTArt/Build/wood*` | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-textures-wood-2 (커밋 a6394e3) |
| Poly Haven 텍스처: green_metal_rust(차량·포의 녹슨 칠) | `View/Resources/FFTTArt/Build/paint*` | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-textures-metal (커밋 71e0529). 색은 평균으로 나눠 무늬만 쓴다 |
| ambientCG 텍스처: Bark001(활엽수 껍질), Bark004(전나무 껍질) | `View/Resources/FFTTArt/Build/bark_*` | ambientCG | CC0 1.0 | github.com/zuujis-cc0/ambientcg-materials-bark (커밋 0d3e299) |
| Poly Haven 텍스처: hessian_380(모래주머니 마대·천막 올) | `View/Resources/FFTTArt/Build/burlap*` | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-textures-textiles-and-leather-2 (커밋 027e0b7). 밝기 무늬만 쓴다 |
| Poly Haven 모델: bolt_action_rifle_7_62 (소총 몸통·노리쇠·방아쇠만, 조준경과 위장천은 뺌) | `View/Resources/FFTTArt/Props/rifle*` | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-models-weapons (커밋 77c5304) 의 glTF 를 OBJ 로 바꿈(개머리 끝을 원점, 총구를 +z 로). 색에 AO 를 구워 넣고, 쇠·거칠기를 Unity 용 지도(R 쇠, A 매끄러움)로 다시 묶음 |
| Poly Haven 모델: old_military_crate (닫힌 상자 하나: 몸통·뚜껑·고리·걸쇠, 안의 천은 뺌) | `View/Resources/FFTTArt/Props/crate*` | Poly Haven | CC0 1.0 | github.com/zuujis-cc0/polyhaven-models-containers-and-storage (커밋 d89e0a5) 의 glTF 를 OBJ 로 바꿈(바닥 가운데를 원점으로). 색에 AO 를 구워 넣고 쇠·거칠기를 Unity 용 지도로 다시 묶음 |
| Poly Haven 모델: barrel_03 (쇠 드럼통) | `View/Resources/FFTTArt/Props/barrel*` | Poly Haven | CC0 1.0 | 같은 미러, 같은 커밋. 파란 칠을 밝기만 남겨 녹슨 갈색과 국방색 두 가지로 다시 칠함 |

쓰는 동작: Idle_Loop, Walk_Loop, Jog_Fwd_Loop, Sprint_Loop, Pistol_Aim_Neutral, Pistol_Shoot, Swim_Fwd_Loop(엎드려 기기로 씀), Death01(쓰러짐).

## Microsoft Rocketbox 라이선스 전문

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Quaternius Universal Animation Library

CC0 1.0 Universal (퍼블릭 도메인). 출처 표시는 의무가 아니지만 고마움을 담아 적는다.
