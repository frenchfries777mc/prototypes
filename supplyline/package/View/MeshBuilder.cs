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
        public readonly List<Vector4> Uv0 = new List<Vector4>(), Uv1 = new List<Vector4>();

        public void Clear() { Verts.Clear(); Normals.Clear(); Colors.Clear(); Tris.Clear(); Uv0.Clear(); Uv1.Clear(); }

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

        public void Apply(Mesh mesh)
        {
            mesh.Clear();
            mesh.indexFormat = Verts.Count > 65000 ? UnityEngine.Rendering.IndexFormat.UInt32 : UnityEngine.Rendering.IndexFormat.UInt16;
            mesh.SetVertices(Verts);
            mesh.SetNormals(Normals);
            mesh.SetColors(Colors);
            if (Uv0.Count > 0) { while (Uv0.Count < Verts.Count) Uv0.Add(Vector4.zero); mesh.SetUVs(0, Uv0); }
            if (Uv1.Count > 0) { while (Uv1.Count < Verts.Count) Uv1.Add(Vector4.zero); mesh.SetUVs(1, Uv1); }
            mesh.SetTriangles(Tris, 0);
        }
    }
}
