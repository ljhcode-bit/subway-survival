using System;
using System.Collections.Generic;
using UnityEngine;
using SubwaySurvival.Subway;
using SubwaySurvival.Passengers;

namespace SubwaySurvival.Core
{
    public enum StationPhase
    {
        Drive = 0,
        Brake = 1,
        Stop = 2,
        Depart = 3
    }

    [Serializable]
    public class UniqueCharacterEntry
    {
        public string modelId = "ped_01";
        public GameObject prefab;
    }

    /// <summary>
    /// 6-Station Round Loop Manager + Single-Frame Passenger Update Pipeline + Unique Model Lock (`initialSpawnCount = 8`).
    /// Guarantees zero duplicate character models within the active scene while unique prefabs remain in the pool.
    /// </summary>
    public class GameLoopManager : MonoBehaviour
    {
        public static readonly string[] Line2StationCourse = new string[]
        {
            "신도림 ➔ 구로디지털단지",
            "구로디지털단지 ➔ 홍대입구",
            "홍대입구 ➔ 을지로입구",
            "을지로입구 ➔ 성수 (환승)",
            "성수 ➔ 강남",
            "강남 ➔ 사당 (최종)"
        };

        [Header("References")]
        public SubwaySpaceDefinition subwaySpace;

        [Header("Spawn & Unique Model Lock (Start Small = 8)")]
        [Range(2, 20)] public int initialSpawnCount = 8;
        [Range(0, 16)] public int initialSeatedNpcCount = 5;
        public List<UniqueCharacterEntry> characterModelPool = new List<UniqueCharacterEntry>();

        [Header("6-Station Phase Timers (Seconds)")]
        public float driveDuration = 20f;
        public float brakeDuration = 5.5f;
        public float stopDuration = 9f;
        public float departDuration = 3f;

        private readonly HashSet<string> activeLockedModelIds = new HashSet<string>();
        private readonly List<PassengerStateMachine> activeStates = new List<PassengerStateMachine>();
        private readonly List<PassengerMovementAndAvoidance> activeMovers = new List<PassengerMovementAndAvoidance>();
        private readonly List<PassengerAnimationBridge> activeAnimBridges = new List<PassengerAnimationBridge>();

        public int CurrentStationIndex { get; private set; }
        public StationPhase CurrentPhase { get; private set; }
        public float PhaseTimeRemaining { get; private set; }
        public PassengerStateMachine PlayerPassenger { get; private set; }
        public int ActivePassengerCount { get { return activeStates.Count; } }

        public string CurrentRouteDisplayName
        {
            get
            {
                if (Line2StationCourse.Length == 0) return "2호선";
                return Line2StationCourse[Mathf.Clamp(CurrentStationIndex, 0, Line2StationCourse.Length - 1)];
            }
        }

        private void Start()
        {
            if (subwaySpace == null) subwaySpace = FindObjectOfType<SubwaySpaceDefinition>();
            if (subwaySpace != null) subwaySpace.BuildDefaultLayoutIfEmpty();

            StartNewRound();
        }

        public void StartNewRound()
        {
            ClearActivePassengers();
            if (subwaySpace != null)
            {
                subwaySpace.ClearAllSeatLocks();
                subwaySpace.doorsOpen = false;
            }

            CurrentStationIndex = 0;
            EnterPhase(StationPhase.Drive);
            SpawnInitialUniqueCommuters();
        }

        private void ClearActivePassengers()
        {
            for (int i = activeStates.Count - 1; i >= 0; i--)
            {
                if (activeStates[i] != null)
                {
                    Destroy(activeStates[i].gameObject);
                }
            }
            activeStates.Clear();
            activeMovers.Clear();
            activeAnimBridges.Clear();
            activeLockedModelIds.Clear();
            PlayerPassenger = null;
        }

        private void SpawnInitialUniqueCommuters()
        {
            if (subwaySpace == null) return;

            int totalToSpawn = Mathf.Max(2, initialSpawnCount);
            int targetSeated = Mathf.Clamp(initialSeatedNpcCount, 0, Mathf.Min(totalToSpawn - 1, subwaySpace.seatSlots.Count));

            // Shuffle seat indices so initial seated commuters spread naturally
            List<int> seatOrder = new List<int>(subwaySpace.seatSlots.Count);
            for (int i = 0; i < subwaySpace.seatSlots.Count; i++) seatOrder.Add(i);
            for (int i = seatOrder.Count - 1; i > 0; i--)
            {
                int j = UnityEngine.Random.Range(0, i + 1);
                int tmp = seatOrder[i];
                seatOrder[i] = seatOrder[j];
                seatOrder[j] = tmp;
            }

            // 1. Spawn Player (`ME`) standing in central aisle
            Vector3 playerPos = subwaySpace.transform.TransformPoint(new Vector3(-0.35f, subwaySpace.floorY, 0.05f));
            PlayerPassenger = SpawnSingleUniquePassenger(playerPos, true, "Player_ME");

            // 2. Spawn seated NPCs locked onto distinct seats
            int seatedSpawned = 0;
            for (int i = 0; i < seatOrder.Count && seatedSpawned < targetSeated; i++)
            {
                SeatSlot slot = subwaySpace.seatSlots[seatOrder[i]];
                if (!slot.IsAvailable) continue;

                Vector3 spawnPos = slot.GetWorldStandFrontPosition(subwaySpace.transform, 0.1f);
                PassengerStateMachine npc = SpawnSingleUniquePassenger(spawnPos, false, "Passenger_Seated_" + seatedSpawned);
                npc.TrySitOnSeat(slot, subwaySpace.transform, true);
                seatedSpawned++;
            }

            // 3. Spawn remaining standing competitors well-spaced (>= 1.2m apart) along central aisle
            int standingRemaining = totalToSpawn - 1 - seatedSpawned;
            for (int i = 0; i < standingRemaining; i++)
            {
                float x = -2.8f + (i * 1.85f) % 5.8f;
                float z = (i % 2 == 0) ? -0.32f : 0.32f;
                Vector3 aislePos = subwaySpace.transform.TransformPoint(new Vector3(x, subwaySpace.floorY, z));
                SpawnSingleUniquePassenger(aislePos, false, "Passenger_Aisle_" + i);
            }
        }

        /// <summary>
        /// Draws a strictly unused `modelId` from `characterModelPool` (`Unique Model Lock`).
        /// Falls back to clean capsule placeholder only if no prefabs are assigned yet in the Inspector.
        /// </summary>
        private PassengerStateMachine SpawnSingleUniquePassenger(Vector3 worldPos, bool isPlayer, string objectName)
        {
            UniqueCharacterEntry chosen = DrawUniqueModelFromPool();
            GameObject instance;

            if (chosen != null && chosen.prefab != null)
            {
                instance = Instantiate(chosen.prefab, worldPos, Quaternion.identity, transform);
            }
            else
            {
                instance = CreateFallbackPrototypePassenger(worldPos, isPlayer, chosen != null ? chosen.modelId : objectName);
            }

            instance.name = objectName + (chosen != null ? ("_" + chosen.modelId) : "");

            PassengerStateMachine sm = instance.GetComponent<PassengerStateMachine>();
            if (sm == null) sm = instance.AddComponent<PassengerStateMachine>();
            sm.isPlayer = isPlayer;
            sm.modelId = chosen != null ? chosen.modelId : instance.name;

            PassengerMovementAndAvoidance mover = instance.GetComponent<PassengerMovementAndAvoidance>();
            if (mover == null) mover = instance.AddComponent<PassengerMovementAndAvoidance>();

            PassengerAnimationBridge bridge = instance.GetComponent<PassengerAnimationBridge>();
            if (bridge == null) bridge = instance.AddComponent<PassengerAnimationBridge>();

            activeStates.Add(sm);
            activeMovers.Add(mover);
            activeAnimBridges.Add(bridge);
            return sm;
        }

        private UniqueCharacterEntry DrawUniqueModelFromPool()
        {
            if (characterModelPool == null || characterModelPool.Count == 0)
            {
                string syntheticId = "proto_" + (activeLockedModelIds.Count + 1).ToString("00");
                activeLockedModelIds.Add(syntheticId);
                return new UniqueCharacterEntry { modelId = syntheticId, prefab = null };
            }

            List<UniqueCharacterEntry> unlocked = new List<UniqueCharacterEntry>();
            for (int i = 0; i < characterModelPool.Count; i++)
            {
                UniqueCharacterEntry entry = characterModelPool[i];
                if (entry != null && !string.IsNullOrEmpty(entry.modelId) && !activeLockedModelIds.Contains(entry.modelId))
                {
                    unlocked.Add(entry);
                }
            }

            UniqueCharacterEntry picked;
            if (unlocked.Count > 0)
            {
                picked = unlocked[UnityEngine.Random.Range(0, unlocked.Count)];
            }
            else
            {
                // Pool exhausted (>20 characters): fallback to least-recently used variant
                picked = characterModelPool[activeLockedModelIds.Count % characterModelPool.Count];
            }

            if (picked != null && !string.IsNullOrEmpty(picked.modelId))
            {
                activeLockedModelIds.Add(picked.modelId);
            }
            return picked;
        }

        private GameObject CreateFallbackPrototypePassenger(Vector3 worldPos, bool isPlayer, string seedId)
        {
            GameObject root = new GameObject("PassengerRoot");
            root.transform.SetParent(transform);
            root.transform.position = worldPos;

            GameObject visual = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            visual.name = "VisualPivot";
            Destroy(visual.GetComponent<Collider>());
            visual.transform.SetParent(root.transform, false);
            visual.transform.localPosition = new Vector3(0f, 0.88f, 0f);
            visual.transform.localScale = new Vector3(0.48f, 0.88f, 0.48f);

            Renderer rend = visual.GetComponent<Renderer>();
            if (rend != null)
            {
                float hue = Mathf.Abs(seedId.GetHashCode() % 100) / 100f;
                Color col = isPlayer ? new Color(0.15f, 0.78f, 0.95f) : Color.HSVToRGB(hue, 0.42f, 0.75f);
                Material mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
                mat.color = col;
                rend.sharedMaterial = mat;
            }
            return root;
        }

        private void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, 0.05f);
            UpdateStationPhaseLoop(dt);

            // Player Space key stand-up shortcut when seated
            if (PlayerPassenger != null && PlayerPassenger.IsSitting && Input.GetKeyDown(KeyCode.Space) && subwaySpace != null)
            {
                Vector3 standPos;
                PlayerPassenger.TryStandUp(subwaySpace.transform, out standPos);
            }

            // =========================================================================
            // STRICT SINGLE-FRAME PASSENGER UPDATE PIPELINE (ZERO MULTI-TOGGLE JITTER)
            // 1) Tick state timers & cooldown locks
            // 2) Steering avoidance & movement integration (`Sitting` excluded)
            // 3) Global unavoidable collision separation & bump reaction (`Sitting` fixed)
            // 4) Locomotion state update (`Standing` <-> `Walking`) & Animator sync
            // =========================================================================
            for (int i = 0; i < activeStates.Count; i++)
            {
                if (activeStates[i] != null) activeStates[i].TickTimers(dt);
            }

            for (int i = 0; i < activeMovers.Count; i++)
            {
                if (activeMovers[i] != null) activeMovers[i].StepMovementAndSteering(dt, subwaySpace, activeMovers);
            }

            PassengerMovementAndAvoidance.ResolveAllCollisions(activeMovers, subwaySpace);

            for (int i = 0; i < activeStates.Count; i++)
            {
                PassengerStateMachine sm = activeStates[i];
                PassengerMovementAndAvoidance mv = activeMovers[i];
                PassengerAnimationBridge br = activeAnimBridges[i];
                if (sm == null) continue;

                sm.UpdateLocomotionState(mv != null ? mv.HorizontalSpeed : 0f);
                if (br != null) br.SyncAnimationState(sm, mv, dt);
            }

            CleanupExitedPassengers();
        }

        private void UpdateStationPhaseLoop(float dt)
        {
            PhaseTimeRemaining -= dt;
            if (PhaseTimeRemaining > 0f) return;

            switch (CurrentPhase)
            {
                case StationPhase.Drive:
                    EnterPhase(StationPhase.Brake);
                    break;
                case StationPhase.Brake:
                    EnterPhase(StationPhase.Stop);
                    break;
                case StationPhase.Stop:
                    EnterPhase(StationPhase.Depart);
                    break;
                case StationPhase.Depart:
                    CurrentStationIndex = (CurrentStationIndex + 1) % Line2StationCourse.Length;
                    EnterPhase(StationPhase.Drive);
                    break;
            }
        }

        private void EnterPhase(StationPhase next)
        {
            CurrentPhase = next;
            switch (next)
            {
                case StationPhase.Drive:
                    PhaseTimeRemaining = driveDuration;
                    if (subwaySpace != null) subwaySpace.doorsOpen = false;
                    break;

                case StationPhase.Brake:
                    PhaseTimeRemaining = brakeDuration;
                    break;

                case StationPhase.Stop:
                    PhaseTimeRemaining = stopDuration;
                    if (subwaySpace != null) subwaySpace.doorsOpen = true;
                    TriggerStationAlighters(1);
                    break;

                case StationPhase.Depart:
                    PhaseTimeRemaining = departDuration;
                    if (subwaySpace != null) subwaySpace.doorsOpen = false;
                    break;
            }
        }

        private void TriggerStationAlighters(int count)
        {
            if (subwaySpace == null) return;
            int triggered = 0;
            for (int i = 0; i < activeStates.Count && triggered < count; i++)
            {
                PassengerStateMachine sm = activeStates[i];
                if (sm != null && !sm.isPlayer && sm.IsSitting)
                {
                    sm.BeginExitingTrain(subwaySpace.transform);
                    triggered++;
                }
            }
        }

        private void CleanupExitedPassengers()
        {
            if (subwaySpace == null) return;

            for (int i = activeStates.Count - 1; i >= 0; i--)
            {
                PassengerStateMachine sm = activeStates[i];
                if (sm == null || sm.CurrentState != PassengerState.Exiting) continue;

                Vector3 local = subwaySpace.transform.InverseTransformPoint(sm.transform.position);
                if (local.z <= subwaySpace.platformMinLocalZ + 0.55f)
                {
                    if (!string.IsNullOrEmpty(sm.modelId))
                    {
                        activeLockedModelIds.Remove(sm.modelId);
                    }
                    Destroy(sm.gameObject);
                    activeStates.RemoveAt(i);
                    activeMovers.RemoveAt(i);
                    activeAnimBridges.RemoveAt(i);
                }
            }
        }
    }
}
