using UnityEditor;
using UnityEngine;

namespace Supplyline.EditorTools
{
    /// <summary>
    /// 패키지에 든 진짜 에셋(Resources/FFTTArt)의 가져오기 설정.
    /// 병사 모델과 동작 파일을 모두 사람(Humanoid) 뼈대로 읽어, 다른 뼈대끼리도 동작을 옮겨 입힐 수 있게 한다.
    /// </summary>
    sealed class ArtImport : AssetPostprocessor
    {
        static bool Ours(string path) { return path.Replace('\\', '/').Contains("/Resources/FFTTArt/"); }
        static bool IsProp(string path) { return path.Replace('\\', '/').Contains("/FFTTArt/Props/"); }
        static bool IsAnim(string path) { return path.Replace('\\', '/').Contains("/FFTTArt/Anim/"); }

        // 설정을 바꾸면 이 숫자를 올려 다시 가져오게 한다
        public override uint GetVersion() { return 5; }

        void OnPreprocessModel()
        {
            if (!Ours(assetPath)) return;
            var mi = (ModelImporter)assetImporter;
            if (IsProp(assetPath))
            {
                // 소품(총·상자 등): 뼈대·동작 없이 메시만. 재질은 게임이 만든다
                mi.animationType = ModelImporterAnimationType.None;
                mi.importAnimation = false;
                mi.importBlendShapes = false;
                mi.importCameras = false;
                mi.importLights = false;
                mi.materialImportMode = ModelImporterMaterialImportMode.None;
                mi.isReadable = false;
                return;
            }
            mi.animationType = ModelImporterAnimationType.Human;
            mi.avatarSetup = ModelImporterAvatarSetup.CreateFromThisModel;
            mi.importAnimation = IsAnim(assetPath);
            mi.importBlendShapes = false;
            mi.importCameras = false;
            mi.importLights = false;
            mi.importVisibility = false;
            mi.materialImportMode = ModelImporterMaterialImportMode.ImportViaMaterialDescription;   // 재질 이름(sm002_body 등)을 남긴다. 실제 재질은 게임이 만든다
            mi.isReadable = false;
            mi.optimizeGameObjects = false;   // 손 뼈 자리를 읽어 총을 쥐여 준다
        }

        void OnPreprocessAnimation()
        {
            if (!Ours(assetPath) || !IsAnim(assetPath)) return;
            var mi = (ModelImporter)assetImporter;
            var clips = mi.defaultClipAnimations;
            if (clips == null || clips.Length == 0) return;
            foreach (var c in clips)
            {
                string n = c.name; int bar = n.LastIndexOf('|'); if (bar >= 0) n = n.Substring(bar + 1);
                c.name = n;
                c.loopTime = n.EndsWith("_Loop");
                c.loopPose = c.loopTime;
                // 뿌리 움직임은 자세에 굽는다(게임이 자리를 정한다)
                c.lockRootRotation = true; c.keepOriginalOrientation = true;
                c.lockRootHeightY = true; c.keepOriginalPositionY = true; c.heightFromFeet = false;
                c.lockRootPositionXZ = true; c.keepOriginalPositionXZ = true;
            }
            mi.clipAnimations = clips;
        }

        void OnPreprocessTexture()
        {
            if (!Ours(assetPath)) return;
            var ti = (TextureImporter)assetImporter;
            ti.maxTextureSize = 1024;
            ti.mipmapEnabled = true;
            if (assetPath.Replace('\\', '/').Contains("/FFTTArt/Ground/") || assetPath.Replace('\\', '/').Contains("/FFTTArt/Build/"))
            {
                // 바닥 사진: 비스듬히 내려다보는 카메라라 비등방 거르기로 멀리까지 또렷하게, 이음매 없이 반복
                ti.anisoLevel = 4;
                ti.wrapMode = TextureWrapMode.Repeat;
                ti.filterMode = FilterMode.Trilinear;
            }
            if (assetPath.Contains("_mask")) ti.sRGBTexture = false;   // 쇠·매끄러움 지도는 색이 아니라 값
            if (assetPath.Contains("_normal"))
            {
                ti.textureType = TextureImporterType.NormalMap;
                ti.sRGBTexture = false;
            }
        }
    }
}
