using System.Collections.Generic;
using UnityEngine;

namespace Supplyline.View
{
    /// <summary>상자·원뿔·사각형을 꼭짓점 색과 함께 쌓아 한 메시로 만드는 도우미.</summary>
    public sealed class MeshBuilder
    {
        public readonly List<Vector3> Verts = new List<Vector3>();
        public readonly List<Vector3> Normals = new List<Vector3>();
        public readonly List<Color32> Colors = new List<Color32>();
        public readonly List<int> Tris = new List<int>();
        /// <summary>선택: 지면 꼭짓점의 두 번째 층(맨흙) 색과 비율(UV0), 지면 표시·그늘(UV1). 비어 있으면 넣지 않는다.</summary>
        public readonly List<Vector4> Uv0 = new List<Vector4>(), Uv1 = new List<Vector4>(), Uv2 = new List<Vector4>();

        public void Clear() { Verts.Clear(); Normals.Clear(); Colors.Clear(); Tris.Clear(); Uv0.Clear(); Uv1.Clear(); Uv2.Clear(); }

        public void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 n, Color32 col)
        {
            int i = Verts.Count;
            Verts.Add(a); Verts.Add(b); Verts.Add(c); Verts.Add(d);
            Normals.Add(n); Normals.Add(n); Normals.Add(n); Normals.Add(n);
            Colors.Add(col); Colors.Add(col); Colors.Add(col); Colors.Add(col);
            Tris.Add(i); Tris.Add(i + 1); Tris.Add(i + 2); Tris.Add(i); Tris.Add(i + 2); Tris.Add(i + 3);
        }

        /// <summary>바닥 중심 c 에 놓인 상자. right/forward 는 수평 방향 단위 벡터.</summary>
        public void Box(Vector3 c, Vector3 right, Vector3 forward, float halfW, float halfL, float height, Color32 col)
        {
            Vector3 r = right * halfW, f = forward * halfL, up = Vector3.up * height;
            Vector3 p0 = c - r - f, p1 = c + r - f, p2 = c + r + f, p3 = c - r + f;
            Vector3 q0 = p0 + up, q1 = p1 + up, q2 = p2 + up, q3 = p3 + up;
            Quad(q0, q3, q2, q1, Vector3.up, col);
            Quad(p0, q0, q1, p1, -forward, col);
            Quad(p1, q1, q2, p2, right, col);
            Quad(p2, q2, q3, p3, forward, col);
            Quad(p3, q3, q0, p0, -right, col);
        }

        public void Cone(Vector3 baseCenter, float radius, float height, int sides, Color32 col)
        {
            Vector3 tip = baseCenter + Vector3.up * height;
            for (int k = 0; k < sides; k++)
            {
                float a0 = k * Mathf.PI * 2 / sides, a1 = (k + 1) * Mathf.PI * 2 / sides;
                Vector3 b0 = baseCenter + new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)) * radius;
                Vector3 b1 = baseCenter + new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1)) * radius;
                Vector3 n = Vector3.Cross(tip - b0, b1 - b0).normalized;
                int i = Verts.Count;
                Verts.Add(b0); Verts.Add(tip); Verts.Add(b1);
                Normals.Add(n); Normals.Add(n); Normals.Add(n);
                Colors.Add(col); Colors.Add(col); Colors.Add(col);
                Tris.Add(i); Tris.Add(i + 1); Tris.Add(i + 2);
            }
        }

        /// <summary>삼각형 하나(바깥 법선 = (b-a)x(c-a)). 법선은 꼭짓점마다 따로 줄 수 있다.</summary>
        public void Tri(Vector3 a, Vector3 b, Vector3 c, Vector3 na, Vector3 nb, Vector3 nc, Color32 ca, Color32 cb, Color32 cc)
        {
            int i = Verts.Count;
            Verts.Add(a); Verts.Add(b); Verts.Add(c);
            Normals.Add(na); Normals.Add(nb); Normals.Add(nc);
            Colors.Add(ca); Colors.Add(cb); Colors.Add(cc);
            Tris.Add(i); Tris.Add(i + 1); Tris.Add(i + 2);
        }

        static float H(int a, int b)
        {
            uint h = (uint)(a * 374761393) ^ (uint)(b * 668265263);
            h = (h ^ (h >> 13)) * 1274126177u;
            return ((h ^ (h >> 16)) & 0xFFFF) / 65535f;
        }

        /// <summary>
        /// 울퉁불퉁한 둥근 덩어리(나뭇잎 뭉치, 덤불, 바위). 법선은 매끈한 구의 것이라 부드럽게 그늘진다.
        /// 아래쪽은 bottom 색, 위쪽은 top 색으로 칠해 스스로 그늘진 것처럼 보이게 한다.
        /// </summary>
        public void Blob(Vector3 c, Vector3 radius, int segs, int rings, Color top, Color bottom, int seed, float bumpy)
        {
            int start = Verts.Count;
            for (int r = 0; r <= rings; r++)
            {
                float v = r / (float)rings;              // 0 = 아래, 1 = 위
                float phi = (v - 0.5f) * Mathf.PI;
                float cy = Mathf.Sin(phi), cr = Mathf.Cos(phi);
                for (int k = 0; k <= segs; k++)
                {
                    float a = (k % segs) * Mathf.PI * 2f / segs;
                    var dir = new Vector3(Mathf.Cos(a) * cr, cy, Mathf.Sin(a) * cr);
                    int kk = k % segs;
                    float j = (r == 0 || r == rings) ? 1f : 1f + (H(seed * 31 + kk, seed * 17 + r) - 0.5f) * 2f * bumpy;
                    Verts.Add(c + new Vector3(dir.x * radius.x, dir.y * radius.y, dir.z * radius.z) * j);
                    var nrm = new Vector3(dir.x / radius.x, dir.y / radius.y, dir.z / radius.z).normalized;
                    Normals.Add(nrm);
                    float sh = Mathf.Clamp01(dir.y * 0.5f + 0.5f);
                    sh = sh * sh * (3f - 2f * sh);
                    float spot = 0.90f + 0.20f * H(seed * 7 + kk * 3, r * 11 + seed);
                    Color col = Color.Lerp(bottom, top, sh) * spot; col.a = 1;
                    Colors.Add(col.linear);
                }
            }
            int row = segs + 1;
            for (int r = 0; r < rings; r++)
            for (int k = 0; k < segs; k++)
            {
                int a = start + r * row + k, b = a + 1, d = a + row, e = d + 1;
                Tris.Add(a); Tris.Add(d); Tris.Add(b);
                Tris.Add(b); Tris.Add(d); Tris.Add(e);
            }
        }

        /// <summary>
        /// 축을 마음대로 돌린 타원체(몸통·엉덩이·군화처럼 사람 몸의 둥근 덩어리). ax·ay·az 는 세 반지름 축(길이 = 반지름).
        /// 색은 ay 쪽(위)으로 갈수록 top, 반대쪽은 bottom. 법선은 매끈하게 이어진다.
        /// </summary>
        public void Ellipsoid(Vector3 c, Vector3 ax, Vector3 ay, Vector3 az, int segs, int rings, Color32 top, Color32 bottom)
        {
            int start = Verts.Count;
            Vector3 ix = ax / Mathf.Max(ax.sqrMagnitude, 1e-8f), iy = ay / Mathf.Max(ay.sqrMagnitude, 1e-8f), iz = az / Mathf.Max(az.sqrMagnitude, 1e-8f);
            for (int r = 0; r <= rings; r++)
            {
                float v = r / (float)rings;
                float phi = (v - 0.5f) * Mathf.PI;
                float cy = Mathf.Sin(phi), cr = Mathf.Cos(phi);
                float sh = Mathf.Clamp01(cy * 0.5f + 0.5f);
                sh = sh * sh * (3f - 2f * sh);
                var col = Color32.Lerp(bottom, top, sh);
                for (int k = 0; k <= segs; k++)
                {
                    float a = (k % segs) * Mathf.PI * 2f / segs;
                    float dx = Mathf.Cos(a) * cr, dz = Mathf.Sin(a) * cr;
                    Verts.Add(c + ax * dx + ay * cy + az * dz);
                    Normals.Add((ix * dx + iy * cy + iz * dz).normalized);
                    Colors.Add(col);
                }
            }
            bool flip = Vector3.Dot(Vector3.Cross(ax, ay), az) < 0f;
            int row = segs + 1;
            for (int r = 0; r < rings; r++)
                for (int k = 0; k < segs; k++)
                {
                    int a = start + r * row + k, b = a + 1, d = a + row, e = d + 1;
                    if (!flip) { Tris.Add(a); Tris.Add(d); Tris.Add(b); Tris.Add(b); Tris.Add(d); Tris.Add(e); }
                    else { Tris.Add(a); Tris.Add(b); Tris.Add(d); Tris.Add(b); Tris.Add(e); Tris.Add(d); }
                }
        }

        /// <summary>
        /// 매끈한 면 조각: (u,v)∈[0,1]² 격자를 pos 로 펼치고, 이웃 점으로 법선을 구해 부드럽게 칠한다.
        /// 법선은 up 쪽을 향하게 맞춘다. skip 이 참인 칸은 비운다(그물코). twoSided 면 뒷면도 그린다.
        /// </summary>
        public void Patch(int nu, int nv, System.Func<float, float, Vector3> pos, System.Func<float, float, Vector3, Color> color, Vector3 up, bool twoSided = false, System.Func<int, int, bool> skip = null)
        {
            int start = Verts.Count, row = nu + 1;
            for (int j = 0; j <= nv; j++)
                for (int i = 0; i <= nu; i++)
                {
                    float u = i / (float)nu, v = j / (float)nv;
                    var p = pos(u, v);
                    float du = 0.5f / nu, dv = 0.5f / nv;
                    var tu = pos(Mathf.Min(1f, u + du), v) - pos(Mathf.Max(0f, u - du), v);
                    var tv = pos(u, Mathf.Min(1f, v + dv)) - pos(u, Mathf.Max(0f, v - dv));
                    var n = Vector3.Cross(tv, tu).normalized;
                    if (Vector3.Dot(n, up) < 0) n = -n;
                    Verts.Add(p); Normals.Add(n); Colors.Add(color(u, v, n).linear);
                }
            for (int j = 0; j < nv; j++)
                for (int i = 0; i < nu; i++)
                {
                    if (skip != null && skip(i, j)) continue;
                    int a = start + j * row + i, b = a + 1, d = a + row, e = d + 1;
                    bool fwd = Vector3.Dot(Vector3.Cross(Verts[b] - Verts[a], Verts[d] - Verts[a]), Normals[a]) > 0;
                    if (fwd) { Tris.Add(a); Tris.Add(b); Tris.Add(d); Tris.Add(b); Tris.Add(e); Tris.Add(d); }
                    else { Tris.Add(a); Tris.Add(d); Tris.Add(b); Tris.Add(b); Tris.Add(d); Tris.Add(e); }
                }
            if (!twoSided) return;
            int back = Verts.Count;
            for (int k = start; k < back; k++) { Verts.Add(Verts[k]); Normals.Add(-Normals[k]); Colors.Add(Colors[k]); }
            for (int j = 0; j < nv; j++)
                for (int i = 0; i < nu; i++)
                {
                    if (skip != null && skip(i, j)) continue;
                    int a = back + j * row + i, b = a + 1, d = a + row, e = d + 1;
                    bool fwd = Vector3.Dot(Vector3.Cross(Verts[b] - Verts[a], Verts[d] - Verts[a]), Normals[a]) > 0;
                    if (fwd) { Tris.Add(a); Tris.Add(b); Tris.Add(d); Tris.Add(b); Tris.Add(e); Tris.Add(d); }
                    else { Tris.Add(a); Tris.Add(d); Tris.Add(b); Tris.Add(b); Tris.Add(d); Tris.Add(e); }
                }
        }

        /// <summary>
        /// 모래주머니처럼 불룩한 베개 모양(초타원체: 바닥은 평평하게 눌리고, 윗면은 부풀고, 모서리는 둥글다).
        /// c 는 바닥 가운데. 색은 법선이 위를 볼수록 topCol, 옆·아래로 갈수록 col.
        /// </summary>
        public void Pillow(Vector3 c, Vector3 right, Vector3 forward, float halfW, float halfL, float height, Color col, Color topCol, int nu = 8, int nv = 4)
        {
            const float eV = 0.55f, eH = 0.32f;
            float hh = height * 0.5f;
            int start = Verts.Count, row = nu + 1;
            static float Sp(float v, float e) => Mathf.Sign(v) * Mathf.Pow(Mathf.Abs(v), e);
            for (int j = 0; j <= nv; j++)
            {
                float ph = -Mathf.PI * 0.5f + Mathf.PI * j / nv;
                float cp = Mathf.Cos(ph), sp = Mathf.Sin(ph);
                for (int i = 0; i <= nu; i++)
                {
                    float th = 2f * Mathf.PI * i / nu;
                    float ct = Mathf.Cos(th), st = Mathf.Sin(th);
                    float x = Sp(cp, eV) * Sp(ct, eH), z = Sp(cp, eV) * Sp(st, eH), y = Sp(sp, eV);
                    float ly = y >= 0 ? y * hh * 1.1f : Mathf.Max(y * hh, -hh * 0.55f);
                    // 가운데가 조금 더 불룩하다
                    float bulge = 1f + 0.10f * (1f - Mathf.Abs(x));
                    var p = c + right * (x * halfW) + forward * (z * halfL * bulge) + Vector3.up * (ly + hh * 0.55f);
                    float nx = Sp(cp, 2f - eV) * Sp(ct, 2f - eH) / halfW, nz = Sp(cp, 2f - eV) * Sp(st, 2f - eH) / halfL, ny = Sp(sp, 2f - eV) / hh;
                    var n = (right * nx + forward * nz + Vector3.up * ny).normalized;
                    float k = Mathf.SmoothStep(0f, 1f, n.y * 0.6f + 0.45f);
                    Color cc = Color.Lerp(col, topCol, k) * (y < -0.3f ? 0.75f : 1f);
                    cc.a = 1f;
                    Verts.Add(p); Normals.Add(n); Colors.Add(cc.linear);
                }
            }
            for (int j = 0; j < nv; j++)
                for (int i = 0; i < nu; i++)
                {
                    int a = start + j * row + i, b = a + 1, d = a + row, e = d + 1;
                    Tris.Add(a); Tris.Add(b); Tris.Add(d); Tris.Add(b); Tris.Add(e); Tris.Add(d);
                }
        }

        /// <summary>
        /// 모래주머니 자루: 흙을 채운 천 자루. 가운데가 불룩하고 양 끝은 접혀 납작하게 오므라든다.
        /// 한쪽 끝은 묶은 매듭으로 귀처럼 뾰족하고, 윗면엔 길이 방향 박음질 골이 살짝 꺼진다. 위 단의 무게로 가운데가 처진다.
        /// right = 길이 방향, forward = 폭 방향. 법선은 면에서 모아 구한다.
        /// </summary>
        public void Sack(Vector3 c, Vector3 right, Vector3 forward, float halfLen, float halfWid, float height, Color col, Color topCol, int seed, int nu = 12, int nv = 10)
        {
            int start = Verts.Count, row = nv + 1;
            float hh = height * 0.5f;
            float r1 = Frac(Mathf.Sin(seed * 12.9898f + 3.1f) * 43758.55f), r2 = Frac(Mathf.Sin(seed * 78.233f + 1.7f) * 24634.63f);
            float tied = r1 < 0.5f ? -1f : 1f;                 // 매듭 진 끝
            float sag = 0.10f + 0.10f * r2;                      // 가운데 처짐
            float tilt = (r2 - 0.5f) * 0.08f;                    // 흙이 한쪽으로 쏠림
            for (int i = 0; i <= nu; i++)
            {
                float t = -1f + 2f * i / nu;
                float at = Mathf.Abs(t);
                // 끝으로 갈수록 폭은 천천히, 높이는 빨리 준다(접힌 끝이 납작하다). 매듭 쪽은 더 뾰족하다
                bool tiedEnd = t * tied > 0f;
                float wP = Mathf.Pow(Mathf.Max(0f, 1f - Mathf.Pow(at, tiedEnd ? 2.2f : 4.0f)), tiedEnd ? 0.55f : 0.30f);
                float hP = Mathf.Pow(Mathf.Max(0f, 1f - Mathf.Pow(at, tiedEnd ? 1.8f : 2.6f)), 0.55f);
                float w = halfWid * Mathf.Max(wP, 0.02f), h = hh * Mathf.Max(hP, 0.02f);
                float mid = 1f - sag * (1f - at * at) * 0.5f + tilt * t;
                for (int j = 0; j <= nv; j++)
                {
                    float ph = 2f * Mathf.PI * j / nv;
                    float cz = Mathf.Cos(ph), sy = Mathf.Sin(ph);
                    float z = Mathf.Sign(cz) * Mathf.Pow(Mathf.Abs(cz), 0.62f);
                    float y = Mathf.Sign(sy) * Mathf.Pow(Mathf.Abs(sy), 0.70f);
                    // 바닥은 아랫단 위에 눌려 납작하다
                    float ly = y >= 0f ? y * h * 1.15f * mid : Mathf.Max(y * h, -h * 0.50f);
                    // 흙이 고르게 차지 않아 울퉁불퉁하고, 매듭 쪽 끝은 천이 모여 잔주름이 방사형으로 진다
                    float lump = 1f + 0.07f * Mathf.Sin(t * 4.1f + r1 * 6f) * Mathf.Cos(ph * 2f + r2 * 5f) + 0.04f * Mathf.Sin(t * 8.5f + r2 * 9f) * Mathf.Sin(ph * 3f + r1 * 4f);
                    float gather = tiedEnd ? 0.20f * at * at * at * Mathf.Sin(ph * 7f + r1 * 20f) : 0.07f * at * at * at * at * Mathf.Sin(ph * 5f + r2 * 11f);
                    z *= lump * (1f + gather);
                    if (y > 0f) ly *= lump * (1f + gather * 0.6f);
                    // 윗면 박음질 골: 가운데 줄이 조금 꺼진다
                    float seam = y > 0f ? 0.06f * height * Mathf.Exp(-z * z * 30f) * y * (1f - at) : 0f;
                    // 옆구리가 바깥으로 부풀어 위아래 단 사이로 비어져 나온다
                    float side = 1f + 0.08f * (1f - Mathf.Abs(y)) * (1f - at);
                    var p = c + right * (t * halfLen) + forward * (z * w * side) + Vector3.up * (ly - seam + hh * 0.55f);
                    Verts.Add(p); Normals.Add(Vector3.zero); Colors.Add(Color.white);
                }
            }
            for (int i = 0; i < nu; i++)
                for (int j = 0; j < nv; j++)
                {
                    int a = start + i * row + j, b = a + 1, d = a + row, e = d + 1;
                    Tris.Add(a); Tris.Add(d); Tris.Add(b); Tris.Add(b); Tris.Add(d); Tris.Add(e);
                }
            // 면 법선을 모은다. 이음매(j = 0 과 nv)는 같은 자리라 서로 더해 매끈하게 잇는다.
            var acc = new Vector3[(nu + 1) * row];
            int t0 = Tris.Count - nu * nv * 6;
            for (int k = t0; k < Tris.Count; k += 3)
            {
                int a = Tris[k], b = Tris[k + 1], d = Tris[k + 2];
                var fn = Vector3.Cross(Verts[b] - Verts[a], Verts[d] - Verts[a]);
                acc[a - start] += fn; acc[b - start] += fn; acc[d - start] += fn;
            }
            for (int i = 0; i <= nu; i++)
            {
                var s = acc[i * row] + acc[i * row + nv];
                acc[i * row] = s; acc[i * row + nv] = s;
            }
            // 끝점은 한 점으로 모여 법선이 흐트러지니 자루 길이 방향으로 둔다
            for (int k = 0; k < acc.Length; k++)
            {
                int i = k / row;
                var n = acc[k];
                // 방향이 안쪽을 향하면 뒤집는다(감는 방향이 축 방향에 따라 바뀐다)
                var radial = Verts[start + k] - (c + right * ((-1f + 2f * i / nu) * halfLen) + Vector3.up * (hh * 0.55f));
                if (Vector3.Dot(n, radial) < 0f) n = -n;
                if (i == 0 || i == nu) n = (right * (i == 0 ? -1f : 1f) + n.normalized * 0.6f);
                n = n.sqrMagnitude > 1e-10f ? n.normalized : Vector3.up;
                Normals[start + k] = n;
                float kk = Mathf.SmoothStep(0f, 1f, n.y * 0.6f + 0.45f);
                Color cc = Color.Lerp(col, topCol, kk) * (Verts[start + k].y < c.y + hh * 0.2f ? 0.80f : 1f);
                cc.a = 1f;
                Colors[start + k] = cc.linear;
            }
            // 감는 방향이 아래를 보게 되었으면 뒤집는다: 윗면 가운데 법선과 면 법선을 견준다
            {
                int a = start + (nu / 2) * row + nv / 4;
                bool flip = false;
                for (int k = t0; k < Tris.Count; k += 3)
                    if (Tris[k] == a) { var fn = Vector3.Cross(Verts[Tris[k + 1]] - Verts[a], Verts[Tris[k + 2]] - Verts[a]); flip = Vector3.Dot(fn, Normals[a]) < 0f; break; }
                if (flip)
                    for (int k = t0; k < Tris.Count; k += 3) { int tmp = Tris[k + 1]; Tris[k + 1] = Tris[k + 2]; Tris[k + 2] = tmp; }
            }
        }

        static float Frac(float x) => x - Mathf.Floor(x);

        /// <summary>매끈한 원기둥(위아래 반지름을 다르게 줄 수 있다). 줄기, 굴뚝, 깃대에 쓴다.</summary>
        public void Cylinder(Vector3 b, float r0, float r1, float height, int sides, Color32 col, Color32 topCol)
        {
            int start = Verts.Count;
            float slope = (r0 - r1) / Mathf.Max(height, 1e-3f);
            for (int k = 0; k <= sides; k++)
            {
                float a = (k % sides) * Mathf.PI * 2f / sides;
                var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                var n = new Vector3(d.x, slope, d.z).normalized;
                Verts.Add(b + d * r0); Normals.Add(n); Colors.Add(col);
                Verts.Add(b + d * r1 + Vector3.up * height); Normals.Add(n); Colors.Add(topCol);
            }
            for (int k = 0; k < sides; k++)
            {
                int a = start + k * 2;
                Tris.Add(a); Tris.Add(a + 1); Tris.Add(a + 2);
                Tris.Add(a + 2); Tris.Add(a + 1); Tris.Add(a + 3);
            }
        }

        /// <summary>
        /// 전나무 한 층: 위에서 보면 별 모양 치마. 가지 끝은 처지고 가지 사이는 안으로 파인다.
        /// 꼭짓점 법선은 바깥·위로 부드럽게 기울여 덩어리가 둥글게 빛을 받게 한다.
        /// </summary>
        public void FirLayer(Vector3 b, float radius, float height, int branches, Color32 baseCol, Color32 tipCol, float droop, float twist, int seed)
        {
            int start = Verts.Count;
            Vector3 tip = b + Vector3.up * height;
            Verts.Add(tip); Normals.Add(Vector3.up); Colors.Add(tipCol);
            int ring = branches * 2;
            for (int k = 0; k < ring; k++)
            {
                float a = twist + k * Mathf.PI * 2f / ring;
                bool outer = (k & 1) == 0;
                float h = Hash01(seed * 31 + k * 7);
                float r = outer ? radius * (0.88f + 0.24f * h) : radius * (0.52f + 0.10f * h);
                float y = outer ? -droop * (0.8f + 0.4f * h) : droop * 0.25f;
                var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                Verts.Add(b + d * r + Vector3.up * y);
                Normals.Add(new Vector3(d.x * height, radius * (outer ? 0.9f : 1.4f), d.z * height).normalized);
                Colors.Add(outer ? baseCol : Color32.Lerp(baseCol, tipCol, 0.35f));
            }
            for (int k = 0; k < ring; k++)
            {
                Tris.Add(start); Tris.Add(start + 1 + (k + 1) % ring); Tris.Add(start + 1 + k);
            }
            // 아래 판(그늘진 속)
            int c0 = Verts.Count;
            Color32 under = Color32.Lerp(baseCol, new Color32(0, 0, 0, 255), 0.45f);
            Verts.Add(b + Vector3.up * (droop * 0.1f)); Normals.Add(Vector3.down); Colors.Add(under);
            for (int k = 0; k < ring; k++)
            {
                Verts.Add(Verts[start + 1 + k]); Normals.Add(Vector3.down); Colors.Add(under);
            }
            for (int k = 0; k < ring; k++)
            {
                Tris.Add(c0); Tris.Add(c0 + 1 + k); Tris.Add(c0 + 1 + (k + 1) % ring);
            }
        }

        /// <summary>
        /// 전나무 가지 한 줄기(잎 달린 가지 끝): 줄기에서 바깥으로 뻗어 끝이 처지는 가늘고 긴 잎판.
        /// 가운데 등줄기가 솟고 양 가장자리가 내려앉은 얕은 ㅅ자 단면이라 위에서 봐도 볼록하게 빛을 받는다.
        /// 뿌리 쪽은 짙고(속 그늘) 끝으로 갈수록 밝다(새순).
        /// </summary>
        public void Frond(Vector3 root, Vector3 dir, float len, float width, float droop, float lift, Color32 baseCol, Color32 tipCol, int seed)
        {
            const int seg = 4;
            int start = Verts.Count;
            var side = new Vector3(-dir.z, 0, dir.x);
            float bend = (Hash01(seed * 13 + 5) - 0.5f) * 0.5f;   // 가지마다 조금씩 옆으로 휜다
            Color32 edgeBase = Color32.Lerp(baseCol, new Color32(0, 0, 0, 255), 0.30f);
            for (int j = 0; j <= seg; j++)
            {
                float t = j / (float)seg;
                var c = root + dir * (len * t) + side * (bend * len * t * t) + Vector3.up * (lift * len * t - droop * t * t);
                float w = width * Mathf.Sin(Mathf.PI * Mathf.Min(1f, 0.25f + t * 0.85f)) * (1f - 0.75f * t * t);
                if (j == seg) w = 0f;
                // 진행 방향 기울기: 처질수록 앞으로 숙인 면
                float slope = lift - 2f * droop * t / Mathf.Max(len, 0.01f);
                var fwd = (dir + Vector3.up * slope).normalized;
                var upN = Vector3.Cross(fwd, side).normalized; if (upN.y < 0) upN = -upN;
                Color32 col = Color32.Lerp(baseCol, tipCol, t * t * (3f - 2f * t));
                Color32 colE = Color32.Lerp(edgeBase, tipCol, t * 0.75f);
                Verts.Add(c - side * w + upN * (-w * 0.18f)); Normals.Add((upN - side * 0.75f).normalized); Colors.Add(colE);
                Verts.Add(c + upN * (w * 0.30f)); Normals.Add(upN); Colors.Add(col);
                Verts.Add(c + side * w + upN * (-w * 0.18f)); Normals.Add((upN + side * 0.75f).normalized); Colors.Add(colE);
            }
            for (int j = 0; j < seg; j++)
            {
                int a = start + j * 3, b = a + 3;
                Tris.Add(a); Tris.Add(a + 1); Tris.Add(b);
                Tris.Add(a + 1); Tris.Add(b + 1); Tris.Add(b);
                Tris.Add(a + 1); Tris.Add(a + 2); Tris.Add(b + 1);
                Tris.Add(a + 2); Tris.Add(b + 2); Tris.Add(b + 1);
            }
            // 잔가지: 마디마다 양옆으로 비스듬히 앞을 향해 삐죽 나온 잔가지 끝(톱니 윤곽).
            // 매끈한 잎판이 아니라 바늘잎 달린 잔가지가 줄지어 난 전나무 가지처럼 보이게 한다.
            for (int j = 0; j < seg; j++)
            {
                int a = start + j * 3, b = a + 3;
                float t = (j + 0.55f) / seg;
                var c = root + dir * (len * t) + side * (bend * len * t * t) + Vector3.up * (lift * len * t - droop * t * t);
                float w = width * Mathf.Sin(Mathf.PI * Mathf.Min(1f, 0.25f + t * 0.85f)) * (1f - 0.75f * t * t);
                Color32 tc = Color32.Lerp(baseCol, tipCol, Mathf.Min(1f, t * 1.3f + 0.25f));
                for (int sgn = -1; sgn <= 1; sgn += 2)
                {
                    int e0 = sgn < 0 ? a : a + 2, e1 = sgn < 0 ? b : b + 2;
                    float tl = w * (0.85f + 0.5f * Hash01(seed * 7 + j * 3 + sgn + 9));
                    var tip = c + (side * sgn * 0.80f + dir * 0.60f).normalized * (w + tl) - Vector3.up * (tl * 0.35f);
                    int ti = Verts.Count;
                    Verts.Add(tip); Normals.Add((Vector3.up + side * sgn * 0.6f).normalized); Colors.Add(tc);
                    // 위에서 볼 때 앞면이 되게 감는다
                    if (Vector3.Cross(Verts[e1] - Verts[e0], tip - Verts[e0]).y >= 0f) { Tris.Add(e0); Tris.Add(e1); Tris.Add(ti); }
                    else { Tris.Add(e0); Tris.Add(ti); Tris.Add(e1); }
                }
            }
        }

        static float Hash01(int n)
        {
            unchecked
            {
                uint x = (uint)n * 747796405u + 2891336453u;
                x = ((x >> (int)((x >> 28) + 4u)) ^ x) * 277803737u;
                return ((x >> 22) ^ x) / 4294967295f;
            }
        }

        /// <summary>매끈한 원뿔(바늘잎나무의 한 층). 끝으로 갈수록 밝아진다.</summary>
        public void ConeSmooth(Vector3 b, float radius, float height, int sides, Color32 baseCol, Color32 tipCol, float droop)
        {
            int start = Verts.Count;
            Vector3 tip = b + Vector3.up * height;
            for (int k = 0; k <= sides; k++)
            {
                float a = (k % sides) * Mathf.PI * 2f / sides;
                var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                var n = new Vector3(d.x * height, radius, d.z * height).normalized;
                Verts.Add(b + d * radius - Vector3.up * droop); Normals.Add(n); Colors.Add(baseCol);
                float am = a + Mathf.PI / sides;
                Verts.Add(tip); Normals.Add(new Vector3(Mathf.Cos(am) * 0.3f, 1f, Mathf.Sin(am) * 0.3f).normalized); Colors.Add(tipCol);
            }
            for (int k = 0; k < sides; k++)
            {
                int a = start + k * 2;
                Tris.Add(a); Tris.Add(a + 1); Tris.Add(a + 2);
            }
            // 아래 판
            int c0 = Verts.Count;
            Verts.Add(b - Vector3.up * droop * 0.6f); Normals.Add(Vector3.down); Colors.Add(baseCol);
            for (int k = 0; k < sides; k++)
            {
                float a0 = k * Mathf.PI * 2f / sides, a1 = (k + 1) * Mathf.PI * 2f / sides;
                int i = Verts.Count;
                Verts.Add(b + new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)) * radius - Vector3.up * droop); Normals.Add(Vector3.down); Colors.Add(baseCol);
                Verts.Add(b + new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1)) * radius - Vector3.up * droop); Normals.Add(Vector3.down); Colors.Add(baseCol);
                Tris.Add(c0); Tris.Add(i); Tris.Add(i + 1);
            }
        }

        /// <summary>a 에서 b 로 가는 둥근 관(팔다리, 총열, 바퀴). 양 끝 마개 포함.</summary>
        public void Tube(Vector3 a, Vector3 b, float r0, float r1, int sides, Color32 ca, Color32 cb, bool caps = true)
        {
            var ax = b - a; float len = ax.magnitude; if (len < 1e-4f) return;
            ax /= len;
            var u = Mathf.Abs(ax.y) < 0.95f ? Vector3.Cross(ax, Vector3.up).normalized : Vector3.Cross(ax, Vector3.right).normalized;
            var v = Vector3.Cross(u, ax);
            int start = Verts.Count;
            float slope = (r0 - r1) / len;
            for (int k = 0; k <= sides; k++)
            {
                float t = (k % sides) * Mathf.PI * 2f / sides;
                var d = u * Mathf.Cos(t) + v * Mathf.Sin(t);
                var n = (d + ax * slope).normalized;
                Verts.Add(a + d * r0); Normals.Add(n); Colors.Add(ca);
                Verts.Add(b + d * r1); Normals.Add(n); Colors.Add(cb);
            }
            for (int k = 0; k < sides; k++)
            {
                int i = start + k * 2;
                // 바깥 법선 = (b-a)x(c-a): 아래(i) → 위(i+1) → 다음 아래(i+2) 순서가 바깥을 향한다
                Tris.Add(i); Tris.Add(i + 1); Tris.Add(i + 2);
                Tris.Add(i + 1); Tris.Add(i + 3); Tris.Add(i + 2);
            }
            if (!caps) return;
            Cap(a, -ax, u, v, r0, sides, ca, true);
            Cap(b, ax, u, v, r1, sides, cb, false);
        }

        void Cap(Vector3 c, Vector3 n, Vector3 u, Vector3 v, float r, int sides, Color32 col, bool flip)
        {
            int c0 = Verts.Count;
            Verts.Add(c); Normals.Add(n); Colors.Add(col);
            for (int k = 0; k <= sides; k++)
            {
                float t = (k % sides) * Mathf.PI * 2f / sides;
                Verts.Add(c + (u * Mathf.Cos(t) + v * Mathf.Sin(t)) * r); Normals.Add(n); Colors.Add(col);
            }
            for (int k = 0; k < sides; k++)
            {
                if (flip) { Tris.Add(c0); Tris.Add(c0 + 1 + k); Tris.Add(c0 + 2 + k); }
                else { Tris.Add(c0); Tris.Add(c0 + 2 + k); Tris.Add(c0 + 1 + k); }
            }
        }

        /// <summary>
        /// 아래·위 크기가 다른 사각 기둥(몸통). 아래 중심 a, 위 중심 b, 가로축 right, 앞축 fwd(수평이 아니어도 된다).
        /// </summary>
        public void Frustum(Vector3 a, Vector3 b, Vector3 right, Vector3 fwd, float bw, float bd, float tw, float td, Color32 ca, Color32 cb)
        {
            Vector3 a0 = a - right * bw - fwd * bd, a1 = a + right * bw - fwd * bd, a2 = a + right * bw + fwd * bd, a3 = a - right * bw + fwd * bd;
            Vector3 b0 = b - right * tw - fwd * td, b1 = b + right * tw - fwd * td, b2 = b + right * tw + fwd * td, b3 = b - right * tw + fwd * td;
            Side(a0, b0, b1, a1, ca, cb);
            Side(a1, b1, b2, a2, ca, cb);
            Side(a2, b2, b3, a3, ca, cb);
            Side(a3, b3, b0, a0, ca, cb);
            var up = (b - a).normalized;
            Quad(b0, b3, b2, b1, up, cb);
            Quad(a0, a1, a2, a3, -up, ca);
        }

        void Side(Vector3 p0, Vector3 p1, Vector3 p2, Vector3 p3, Color32 lo, Color32 hi)
        {
            var n = Vector3.Cross(p1 - p0, p3 - p0).normalized;
            int i = Verts.Count;
            Verts.Add(p0); Verts.Add(p1); Verts.Add(p2); Verts.Add(p3);
            Normals.Add(n); Normals.Add(n); Normals.Add(n); Normals.Add(n);
            Colors.Add(lo); Colors.Add(hi); Colors.Add(hi); Colors.Add(lo);
            Tris.Add(i); Tris.Add(i + 1); Tris.Add(i + 2); Tris.Add(i); Tris.Add(i + 2); Tris.Add(i + 3);
        }

        /// <summary>땅에 눕힌 고리(선택 표시).</summary>
        public void Ring(Vector3 c, float r0, float r1, int segs, Color32 col)
        {
            int start = Verts.Count;
            for (int k = 0; k <= segs; k++)
            {
                float t = (k % segs) * Mathf.PI * 2f / segs;
                var d = new Vector3(Mathf.Cos(t), 0, Mathf.Sin(t));
                Verts.Add(c + d * r0); Normals.Add(Vector3.up); Colors.Add(col);
                Verts.Add(c + d * r1); Normals.Add(Vector3.up); Colors.Add(col);
            }
            for (int k = 0; k < segs; k++)
            {
                int i = start + k * 2;
                // 위를 보는 면: 안(i) → 다음 안(i+2) → 바깥(i+1)
                Tris.Add(i); Tris.Add(i + 2); Tris.Add(i + 1);
                Tris.Add(i + 1); Tris.Add(i + 2); Tris.Add(i + 3);
            }
        }

        /// <summary>
        /// 위 모서리를 비스듬히 깎은 상자(바닥 중심 c). 깎인 면이 빛을 받아 차체 윤곽이 또렷해진다.
        /// </summary>
        public void BevelBox(Vector3 c, Vector3 right, Vector3 forward, float halfW, float halfL, float height, float bevel, Color32 col, Color32 topCol)
        {
            float b = Mathf.Min(bevel, Mathf.Min(Mathf.Min(halfW, halfL), height) * 0.9f);
            Vector3 up = Vector3.up;
            Vector3 P(float sx, float sz, float y, float inset) => c + right * (sx * (halfW - inset)) + forward * (sz * (halfL - inset)) + up * y;
            float hb = height - b;
            float[] xs = { -1, 1, 1, -1 }, zs = { -1, -1, 1, 1 };
            for (int k = 0; k < 4; k++)
            {
                int n = (k + 1) & 3;
                Vector3 a0 = P(xs[k], zs[k], 0, 0), a1 = P(xs[n], zs[n], 0, 0);
                Vector3 m0 = P(xs[k], zs[k], hb, 0), m1 = P(xs[n], zs[n], hb, 0);
                Vector3 t0 = P(xs[k], zs[k], height, b), t1 = P(xs[n], zs[n], height, b);
                Vector3 side = ((a0 + a1) * 0.5f - c); side.y = 0; side.Normalize();
                QuadOut(a0, a1, m1, m0, side, col);
                QuadOut(m0, m1, t1, t0, side + up, Color32.Lerp(col, topCol, 0.5f));
            }
            QuadOut(P(-1, -1, height, b), P(1, -1, height, b), P(1, 1, height, b), P(-1, 1, height, b), up, topCol);
        }

        /// <summary>
        /// 두께 있는 판(방패, 받침판 등). a,b,c,d 는 판 가운데 면의 네 모서리, n 은 앞쪽, t 는 두께.
        /// </summary>
        public void Slab(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 n, float t, Color32 front, Color32 edge)
        {
            var h = n.normalized * (t * 0.5f);
            Vector3[] f = { a + h, b + h, c + h, d + h }, k = { a - h, b - h, c - h, d - h };
            var mid = (a + b + c + d) * 0.25f;
            QuadOut(f[0], f[1], f[2], f[3], n, front);
            QuadOut(k[0], k[1], k[2], k[3], -n, Color32.Lerp(front, edge, 0.5f));
            for (int i = 0; i < 4; i++)
            {
                int j = (i + 1) & 3;
                var o = (f[i] + f[j]) * 0.5f - h - mid;
                QuadOut(f[i], f[j], k[j], k[i], o, edge);
            }
        }

        /// <summary>
        /// 바퀴 테(나무 바퀴의 둘레 띠, 고무 타이어 모두). c 는 가운데, axis 는 굴대 방향, rOut/rIn 바깥·안 반지름, halfW 반폭.
        /// </summary>
        public void WheelRim(Vector3 c, Vector3 axis, float rOut, float rIn, float halfW, int segs, Color32 tread, Color32 side)
        {
            axis.Normalize();
            var u = Mathf.Abs(axis.y) < 0.95f ? Vector3.Cross(axis, Vector3.up).normalized : Vector3.Cross(axis, Vector3.right).normalized;
            var v = Vector3.Cross(axis, u);
            for (int k = 0; k < segs; k++)
            {
                float t0 = k * Mathf.PI * 2f / segs, t1 = (k + 1) * Mathf.PI * 2f / segs;
                Vector3 d0 = u * Mathf.Cos(t0) + v * Mathf.Sin(t0), d1 = u * Mathf.Cos(t1) + v * Mathf.Sin(t1), dm = (d0 + d1).normalized;
                Vector3 o0 = c + d0 * rOut, o1 = c + d1 * rOut, i0 = c + d0 * rIn, i1 = c + d1 * rIn, w = axis * halfW;
                QuadOut(o0 - w, o1 - w, o1 + w, o0 + w, dm, tread);
                QuadOut(i0 - w, i1 - w, i1 + w, i0 + w, -dm, side);
                QuadOut(o0 + w, o1 + w, i1 + w, i0 + w, axis, side);
                QuadOut(o0 - w, o1 - w, i1 - w, i0 - w, -axis, side);
            }
        }

        /// <summary>네 점 면. 법선이 outHint 쪽을 보도록 감는 방향을 스스로 맞춘다.</summary>
        public void QuadOut(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 outHint, Color32 col)
        {
            var n = Vector3.Cross(b - a, c - a);
            if (Vector3.Dot(n, outHint) < 0) { n = -n; Quad(a, d, c, b, n.normalized, col); }
            else Quad(a, b, c, d, n.normalized, col);
        }

        /// <summary>세 점 면. 법선이 outHint 쪽을 보도록 감는 방향을 스스로 맞춘다.</summary>
        public void TriOut(Vector3 a, Vector3 b, Vector3 c, Vector3 outHint, Color32 col)
        {
            var n = Vector3.Cross(b - a, c - a);
            if (Vector3.Dot(n, outHint) < 0) { var t = b; b = c; c = t; n = -n; }
            n.Normalize();
            Tri(a, b, c, n, n, n, col, col, col);
        }

        public void Apply(Mesh mesh)
        {
            mesh.Clear();
            mesh.indexFormat = Verts.Count > 65000 ? UnityEngine.Rendering.IndexFormat.UInt32 : UnityEngine.Rendering.IndexFormat.UInt16;
            mesh.SetVertices(Verts);
            mesh.SetNormals(Normals);
            mesh.SetColors(Colors);
            if (Uv0.Count > 0) { while (Uv0.Count < Verts.Count) Uv0.Add(Vector4.zero); mesh.SetUVs(0, Uv0); }
            if (Uv1.Count > 0) { while (Uv1.Count < Verts.Count) Uv1.Add(Vector4.zero); mesh.SetUVs(1, Uv1); }
            if (Uv2.Count > 0) { while (Uv2.Count < Verts.Count) Uv2.Add(Vector4.zero); mesh.SetUVs(2, Uv2); }
            mesh.SetTriangles(Tris, 0);
        }
    }
}
