#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;
using SubwaySurvival.Core;
using SubwaySurvival.Subway;
using SubwaySurvival.UI;

namespace SubwaySurvival.EditorTools
{
    /// <summary>
    /// One-click Unity Editor utility (`Tools/Subway Survival/Build Phase-1 Test Cabin Scene`)
    /// that generates the Line-2 cabin test floor, dual benches, seat cushion anchors, vertical poles,
    /// cutaway 3/4 camera, directional golden-hour lighting, `GameLoopManager` (with auto-discovered
    /// `ped_01..20` character models if imported under `Assets/`), and `SimpleHudController`.
    /// </summary>
    public static class SubwaySetupUtility
    {
        [MenuItem("Tools/Subway Survival/1. Build Phase-1 Test Cabin Scene")]
        public static void BuildPhase1TestScene()
        {
            // 1. Create or refresh SubwayCabinRoot + SubwaySpaceDefinition
            SubwaySpaceDefinition existing = Object.FindObjectOfType<SubwaySpaceDefinition>();
            if (existing != null)
            {
                Undo.DestroyObjectImmediate(existing.gameObject);
            }

            GameObject cabinRoot = new GameObject("SubwayCabin_Line2");
            Undo.RegisterCreatedObjectUndo(cabinRoot, "Create Subway Cabin");
            SubwaySpaceDefinition space = cabinRoot.AddComponent<SubwaySpaceDefinition>();
            space.BuildDefaultLayoutIfEmpty();

            Material floorMat = CreateUrpOrStandardMaterial("CabinFloorMat", new Color(0.49f, 0.50f, 0.52f), 0.45f, 0.1f);
            Material wallMat = CreateUrpOrStandardMaterial("CabinWallMat", new Color(0.83f, 0.84f, 0.83f), 0.65f, 0.12f);
            Material navySeatMat = CreateUrpOrStandardMaterial("NavyMoquetteMat", new Color(0.13f, 0.23f, 0.33f), 0.88f, 0.02f);
            Material burgSeatMat = CreateUrpOrStandardMaterial("BurgundyMoquetteMat", new Color(0.41f, 0.15f, 0.21f), 0.88f, 0.02f);
            Material metalMat = CreateUrpOrStandardMaterial("StainlessPoleMat", new Color(0.62f, 0.65f, 0.68f), 0.24f, 0.86f);

            // Floor & Back Wall
            CreateBoxMesh(cabinRoot.transform, "CabinFloor", new Vector3(0f, -0.1f, 0f), new Vector3(12.6f, 0.2f, 4.85f), floorMat);
            CreateBoxMesh(cabinRoot.transform, "BackWall_Center", new Vector3(0f, 1.45f, -2.35f), new Vector3(8.2f, 2.9f, 0.18f), wallMat);

            // Seat meshes & Cushion Anchors
            Transform seatsParent = new GameObject("SeatSlots").transform;
            seatsParent.SetParent(cabinRoot.transform, false);

            for (int i = 0; i < space.seatSlots.Count; i++)
            {
                SeatSlot slot = space.seatSlots[i];
                Material sMat = slot.isPrioritySeat ? burgSeatMat : navySeatMat;

                GameObject anchor = new GameObject("SeatAnchor_" + slot.slotIndex.ToString("00"));
                anchor.transform.SetParent(seatsParent, false);
                anchor.transform.localPosition = slot.localCushionPos;
                anchor.transform.localRotation = Quaternion.LookRotation(slot.localForward, Vector3.up);
                slot.cushionAnchor = anchor.transform;

                CreateBoxMesh(anchor.transform, "Cushion", new Vector3(0f, -0.06f, 0f), new Vector3(0.86f, 0.12f, 0.56f), sMat);
                CreateBoxMesh(anchor.transform, "Backrest", new Vector3(0f, 0.26f, -0.24f), new Vector3(0.86f, 0.52f, 0.10f), sMat);
            }

            // Poles & Aisle Props
            Transform propsParent = new GameObject("FixedObstacles").transform;
            propsParent.SetParent(cabinRoot.transform, false);
            for (int i = 0; i < space.fixedObstacles.Count; i++)
            {
                FixedObstacleData obs = space.fixedObstacles[i];
                bool isPole = obs.radius <= 0.2f;
                GameObject prim = GameObject.CreatePrimitive(isPole ? PrimitiveType.Cylinder : PrimitiveType.Cube);
                prim.name = obs.label;
                Object.DestroyImmediate(prim.GetComponent<Collider>());
                prim.transform.SetParent(propsParent, false);
                prim.transform.localPosition = new Vector3(obs.localCenter.x, isPole ? 1.25f : 0.32f, obs.localCenter.z);
                prim.transform.localScale = isPole
                    ? new Vector3(obs.radius * 1.4f, 1.25f, obs.radius * 1.4f)
                    : new Vector3(obs.radius * 1.6f, 0.64f, obs.radius * 1.4f);
                Renderer r = prim.GetComponent<Renderer>();
                if (r != null) r.sharedMaterial = metalMat;
            }

            // 2. GameLoopManager + Auto-link imported ped_01..20 models if present under Assets/
            GameLoopManager oldMgr = Object.FindObjectOfType<GameLoopManager>();
            if (oldMgr != null) Undo.DestroyObjectImmediate(oldMgr.gameObject);

            GameObject mgrObj = new GameObject("GameManager_Core");
            Undo.RegisterCreatedObjectUndo(mgrObj, "Create GameLoopManager");
            GameLoopManager loop = mgrObj.AddComponent<GameLoopManager>();
            loop.subwaySpace = space;
            loop.initialSpawnCount = 8;
            loop.initialSeatedNpcCount = 5;
            AutoPopulateModelPool(loop);

            SimpleHudController hud = mgrObj.AddComponent<SimpleHudController>();
            hud.gameLoop = loop;
            hud.subwaySpace = space;

            // 3. Position Main Camera to 3/4 Cutaway Interior View + Golden-Hour Directional Light
            Camera cam = Camera.main;
            if (cam == null)
            {
                GameObject camObj = new GameObject("Main Camera");
                camObj.tag = "MainCamera";
                cam = camObj.AddComponent<Camera>();
            }
            cam.fieldOfView = 32f;
            cam.transform.position = new Vector3(-1.85f, 3.35f, 5.45f);
            cam.transform.LookAt(new Vector3(0.15f, 0.92f, -0.55f));

            Light dirLight = Object.FindObjectOfType<Light>();
            if (dirLight == null)
            {
                GameObject lightObj = new GameObject("Directional Light");
                dirLight = lightObj.AddComponent<Light>();
                dirLight.type = LightType.Directional;
            }
            dirLight.color = new Color(1.0f, 0.82f, 0.64f);
            dirLight.intensity = 1.35f;
            dirLight.shadows = LightShadows.Soft;
            dirLight.transform.rotation = Quaternion.Euler(36f, 28f, 0f);

            Selection.activeGameObject = mgrObj;
            Debug.Log("[SubwaySetupUtility] Phase-1 Subway Cabin, 10 Seat Locks, Fixed Poles, and 8-Commuter GameLoopManager ready!");
        }

        [MenuItem("Tools/Subway Survival/2. Import public/models/peds GLBs Copy Helper")]
        public static void CopyExistingGlbsToAssetsFolder()
        {
            string projectRoot = Directory.GetParent(Application.dataPath).FullName;
            string srcDir = Path.Combine(projectRoot, "public", "models", "peds");
            string dstDir = Path.Combine(Application.dataPath, "Models", "Peds");

            if (!Directory.Exists(srcDir))
            {
                Debug.LogWarning("[SubwaySetupUtility] Source folder not found: " + srcDir);
                return;
            }

            Directory.CreateDirectory(dstDir);
            string[] glbs = Directory.GetFiles(srcDir, "ped_*.glb");
            int copied = 0;
            for (int i = 0; i < glbs.Length; i++)
            {
                string fileName = Path.GetFileName(glbs[i]);
                string dstPath = Path.Combine(dstDir, fileName);
                if (!File.Exists(dstPath))
                {
                    File.Copy(glbs[i], dstPath);
                    copied++;
                }
            }
            AssetDatabase.Refresh();
            Debug.Log("[SubwaySetupUtility] Copied " + copied + " ped_*.glb files into Assets/Models/Peds/ (Install glTFast or UniGLTF to import .glb prefabs).");
        }

        private static void AutoPopulateModelPool(GameLoopManager loop)
        {
            loop.characterModelPool = new List<UniqueCharacterEntry>();
            string[] guids = AssetDatabase.FindAssets("ped_ t:GameObject");
            HashSet<string> added = new HashSet<string>();

            for (int i = 0; i < guids.Length; i++)
            {
                string path = AssetDatabase.GUIDToAssetPath(guids[i]);
                GameObject prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (prefab == null) continue;

                string id = Path.GetFileNameWithoutExtension(path);
                if (added.Add(id))
                {
                    loop.characterModelPool.Add(new UniqueCharacterEntry
                    {
                        modelId = id,
                        prefab = prefab
                    });
                }
            }
        }

        private static Material CreateUrpOrStandardMaterial(string name, Color color, float roughness, float metallic)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            Material mat = new Material(shader) { name = name };
            mat.color = color;
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", 1f - roughness);
            if (mat.HasProperty("_Glossiness")) mat.SetFloat("_Glossiness", 1f - roughness);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            return mat;
        }

        private static GameObject CreateBoxMesh(Transform parent, string name, Vector3 localPos, Vector3 localScale, Material mat)
        {
            GameObject box = GameObject.CreatePrimitive(PrimitiveType.Cube);
            box.name = name;
            Object.DestroyImmediate(box.GetComponent<Collider>());
            box.transform.SetParent(parent, false);
            box.transform.localPosition = localPos;
            box.transform.localScale = localScale;
            Renderer r = box.GetComponent<Renderer>();
            if (r != null) r.sharedMaterial = mat;
            return box;
        }
    }
}
#endif
