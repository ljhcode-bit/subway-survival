using System;
using System.Collections.Generic;
using UnityEngine;

namespace SubwaySurvival.Subway
{
    [Serializable]
    public class FixedObstacleData
    {
        public string label = "Pole";
        public Vector3 localCenter;
        public float radius = 0.16f;
        public bool activeWhenDoorsClosedOnly;
    }

    [Serializable]
    public class SeatSlot
    {
        public int slotIndex;
        public bool isPrioritySeat;
        public Transform cushionAnchor;
        public Vector3 localCushionPos;
        public Vector3 localForward = Vector3.forward;
        public GameObject occupiedBy;

        public bool IsAvailable
        {
            get { return occupiedBy == null; }
        }

        public Vector3 GetWorldCushionPosition(Transform root)
        {
            if (cushionAnchor != null) return cushionAnchor.position;
            return root != null ? root.TransformPoint(localCushionPos) : localCushionPos;
        }

        public Vector3 GetWorldForward(Transform root)
        {
            if (cushionAnchor != null)
            {
                Vector3 fwd = cushionAnchor.forward;
                fwd.y = 0f;
                return fwd.sqrMagnitude > 0.001f ? fwd.normalized : Vector3.forward;
            }
            Vector3 wFwd = root != null ? root.TransformDirection(localForward) : localForward;
            wFwd.y = 0f;
            return wFwd.sqrMagnitude > 0.001f ? wFwd.normalized : Vector3.forward;
        }

        public Vector3 GetWorldStandFrontPosition(Transform root, float standOffset = 0.78f)
        {
            Vector3 cushion = GetWorldCushionPosition(root);
            Vector3 fwd = GetWorldForward(root);
            Vector3 pos = cushion + fwd * standOffset;
            pos.y = root != null ? root.position.y : 0f;
            return pos;
        }

        public bool TryLock(GameObject requester)
        {
            if (requester == null) return false;
            if (occupiedBy != null && occupiedBy != requester) return false;
            occupiedBy = requester;
            return true;
        }

        public void Release(GameObject requester)
        {
            if (occupiedBy == requester)
            {
                occupiedBy = null;
            }
        }

        public void ClearLock()
        {
            occupiedBy = null;
        }
    }

    /// <summary>
    /// Single source of truth for walkable cabin aisle bounds, static obstacles (poles, walls, doors, luggage props),
    /// and exclusive 1-occupant seat slots (`occupiedBy`).
    /// </summary>
    public class SubwaySpaceDefinition : MonoBehaviour
    {
        [Header("Walkable Aisle Bounds (Local Space)")]
        public Vector2 aisleXRange = new Vector2(-5.95f, 5.95f);
        public Vector2 aisleZRange = new Vector2(-0.98f, 0.98f);
        public float floorY = 0f;

        [Header("Sliding Door Portals (Local Space)")]
        public float[] doorCenterX = new float[] { -4.95f, 4.95f };
        public float doorHalfWidth = 0.62f;
        public float backWallLocalZ = -2.18f;
        public float platformMinLocalZ = -4.25f;
        public bool doorsOpen;

        [Header("Bench No-Walk Keep-Out Boxes (Local Space)")]
        public Rect backBenchRect = new Rect(-4.02f, -2.42f, 8.04f, 1.34f);
        public Rect frontBenchRect = new Rect(-3.32f, 1.08f, 6.64f, 1.34f);

        [Header("Static Obstacles (Poles / Partitions / Props)")]
        public List<FixedObstacleData> fixedObstacles = new List<FixedObstacleData>();

        [Header("Seat Slots (Single-Occupant Locked)")]
        public List<SeatSlot> seatSlots = new List<SeatSlot>();

        private void Reset()
        {
            BuildDefaultLayoutIfEmpty();
        }

        public void BuildDefaultLayoutIfEmpty()
        {
            if (fixedObstacles.Count == 0)
            {
                fixedObstacles.Add(new FixedObstacleData { label = "LeftPole", localCenter = new Vector3(-3.5f, 0f, 0f), radius = 0.14f });
                fixedObstacles.Add(new FixedObstacleData { label = "CenterPole", localCenter = new Vector3(-0.45f, 0f, 0.08f), radius = 0.14f });
                fixedObstacles.Add(new FixedObstacleData { label = "RightPole", localCenter = new Vector3(3.5f, 0f, 0f), radius = 0.14f });
                fixedObstacles.Add(new FixedObstacleData { label = "SuitcaseProp", localCenter = new Vector3(-2.15f, 0f, -0.18f), radius = 0.34f });
                fixedObstacles.Add(new FixedObstacleData { label = "MarketCartProp", localCenter = new Vector3(2.25f, 0f, 0.16f), radius = 0.36f });
            }

            if (seatSlots.Count == 0)
            {
                int idx = 0;
                // Back row: 6 seats facing +Z into central aisle
                for (int i = 0; i < 6; i++)
                {
                    float x = -2.75f + i * 1.1f;
                    seatSlots.Add(new SeatSlot
                    {
                        slotIndex = idx++,
                        isPrioritySeat = (i == 0 || i == 5),
                        localCushionPos = new Vector3(x, 0.42f, -1.72f),
                        localForward = Vector3.forward
                    });
                }
                // Front row: 4 seats facing -Z into central aisle
                for (int i = 0; i < 4; i++)
                {
                    float x = -1.8f + i * 1.2f;
                    seatSlots.Add(new SeatSlot
                    {
                        slotIndex = idx++,
                        isPrioritySeat = (i == 0 || i == 3),
                        localCushionPos = new Vector3(x, 0.42f, 1.72f),
                        localForward = Vector3.back
                    });
                }
            }
        }

        public void ClearAllSeatLocks()
        {
            for (int i = 0; i < seatSlots.Count; i++)
            {
                seatSlots[i].ClearLock();
            }
        }

        public int GetAvailableSeatCount()
        {
            int count = 0;
            for (int i = 0; i < seatSlots.Count; i++)
            {
                if (seatSlots[i].IsAvailable) count++;
            }
            return count;
        }

        public SeatSlot FindNearestAvailableSeat(Vector3 worldPos, float maxDistance)
        {
            SeatSlot best = null;
            float bestDist = maxDistance;
            for (int i = 0; i < seatSlots.Count; i++)
            {
                SeatSlot slot = seatSlots[i];
                if (!slot.IsAvailable) continue;
                Vector3 target = slot.GetWorldStandFrontPosition(transform, 0.32f);
                float dist = Vector2.Distance(new Vector2(worldPos.x, worldPos.z), new Vector2(target.x, target.z));
                if (dist <= bestDist)
                {
                    bestDist = dist;
                    best = slot;
                }
            }
            return best;
        }

        public Vector3 GetNearestDoorExitPoint(Vector3 worldPos)
        {
            Vector3 local = transform.InverseTransformPoint(worldPos);
            float chosenX = doorCenterX != null && doorCenterX.Length > 0 ? doorCenterX[0] : -4.95f;
            float minAbs = Mathf.Abs(local.x - chosenX);
            if (doorCenterX != null)
            {
                for (int i = 1; i < doorCenterX.Length; i++)
                {
                    float d = Mathf.Abs(local.x - doorCenterX[i]);
                    if (d < minAbs)
                    {
                        minAbs = d;
                        chosenX = doorCenterX[i];
                    }
                }
            }
            return transform.TransformPoint(new Vector3(chosenX, floorY, platformMinLocalZ + 0.35f));
        }

        public Vector3 GetNearestDoorAisleEntry(Vector3 worldPos)
        {
            Vector3 exitWorld = GetNearestDoorExitPoint(worldPos);
            Vector3 exitLocal = transform.InverseTransformPoint(exitWorld);
            return transform.TransformPoint(new Vector3(exitLocal.x, floorY, -0.35f));
        }

        public bool IsInOpenDoorCorridorLocal(float localX)
        {
            if (!doorsOpen || doorCenterX == null) return false;
            for (int i = 0; i < doorCenterX.Length; i++)
            {
                if (Mathf.Abs(localX - doorCenterX[i]) <= doorHalfWidth) return true;
            }
            return false;
        }

        /// <summary>
        /// Evaluates free clearance [0 .. maxProbe] from a world sample point against cabin walls,
        /// bench boxes, closed doors, and fixed poles/props.
        /// </summary>
        public float EvaluateStaticClearanceAtWorldPoint(Vector3 worldSample, float agentRadius)
        {
            Vector3 local = transform.InverseTransformPoint(worldSample);
            float minClearance = 10f;
            bool inDoor = IsInOpenDoorCorridorLocal(local.x);

            float leftGap = (local.x - aisleXRange.x) - agentRadius;
            float rightGap = (aisleXRange.y - local.x) - agentRadius;
            minClearance = Mathf.Min(minClearance, Mathf.Min(leftGap, rightGap));

            if (!inDoor)
            {
                float backAisleGap = (local.z - aisleZRange.x) - agentRadius;
                minClearance = Mathf.Min(minClearance, backAisleGap);
            }
            else
            {
                float platGap = (local.z - platformMinLocalZ) - agentRadius;
                minClearance = Mathf.Min(minClearance, platGap);
            }

            float frontAisleGap = (aisleZRange.y - local.z) - agentRadius;
            minClearance = Mathf.Min(minClearance, frontAisleGap);

            // Bench boxes
            if (ExpandRect(backBenchRect, agentRadius).Contains(new Vector2(local.x, local.z)))
            {
                minClearance = -0.25f;
            }
            if (ExpandRect(frontBenchRect, agentRadius).Contains(new Vector2(local.x, local.z)))
            {
                minClearance = -0.25f;
            }

            // Fixed poles & aisle props
            for (int i = 0; i < fixedObstacles.Count; i++)
            {
                FixedObstacleData obs = fixedObstacles[i];
                if (obs.activeWhenDoorsClosedOnly && doorsOpen) continue;
                float d = Vector2.Distance(new Vector2(local.x, local.z), new Vector2(obs.localCenter.x, obs.localCenter.z));
                float gap = d - (obs.radius + agentRadius);
                if (gap < minClearance) minClearance = gap;
            }

            return minClearance;
        }

        /// <summary>
        /// Hard-clamps a standing/walking passenger inside valid cabin boundaries and pushes out of benches/poles.
        /// Returns true if a boundary/obstacle contact occurred (with world push normal for physical reaction).
        /// </summary>
        public bool ClampAndResolveStaticObstacles(ref Vector3 worldPos, float agentRadius, out Vector3 worldPushNormal, out float penetration)
        {
            Vector3 local = transform.InverseTransformPoint(worldPos);
            local.y = floorY;
            worldPushNormal = Vector3.zero;
            penetration = 0f;
            bool collided = false;

            // 1. Resolve circular poles & props
            for (int i = 0; i < fixedObstacles.Count; i++)
            {
                FixedObstacleData obs = fixedObstacles[i];
                if (obs.activeWhenDoorsClosedOnly && doorsOpen) continue;
                Vector2 diff = new Vector2(local.x - obs.localCenter.x, local.z - obs.localCenter.z);
                float dist = diff.magnitude;
                float minD = obs.radius + agentRadius;
                if (dist < minD)
                {
                    Vector2 n = dist > 0.001f ? diff / dist : Vector2.right;
                    float over = minD - dist;
                    local.x += n.x * over;
                    local.z += n.y * over;
                    worldPushNormal = transform.TransformDirection(new Vector3(n.x, 0f, n.y)).normalized;
                    penetration = Mathf.Max(penetration, over);
                    collided = true;
                }
            }

            // 2. Resolve bench AABB keep-out boxes
            collided |= PushOutOfRect(ref local, backBenchRect, agentRadius, +1f, ref worldPushNormal, ref penetration);
            collided |= PushOutOfRect(ref local, frontBenchRect, agentRadius, -1f, ref worldPushNormal, ref penetration);

            // 3. Clamp X walls & Z aisle/door walls
            bool inDoor = IsInOpenDoorCorridorLocal(local.x);
            float minX = aisleXRange.x + agentRadius;
            float maxX = aisleXRange.y - agentRadius;
            if (local.x < minX) { penetration = Mathf.Max(penetration, minX - local.x); local.x = minX; worldPushNormal = transform.right; collided = true; }
            else if (local.x > maxX) { penetration = Mathf.Max(penetration, local.x - maxX); local.x = maxX; worldPushNormal = -transform.right; collided = true; }

            float minZ = inDoor ? (platformMinLocalZ + agentRadius) : (aisleZRange.x + agentRadius);
            float maxZ = aisleZRange.y - agentRadius;
            if (local.z < minZ) { penetration = Mathf.Max(penetration, minZ - local.z); local.z = minZ; worldPushNormal = transform.forward; collided = true; }
            else if (local.z > maxZ) { penetration = Mathf.Max(penetration, local.z - maxZ); local.z = maxZ; worldPushNormal = -transform.forward; collided = true; }

            worldPos = transform.TransformPoint(local);
            return collided;
        }

        private static Rect ExpandRect(Rect r, float pad)
        {
            return new Rect(r.xMin - pad, r.yMin - pad, r.width + pad * 2f, r.height + pad * 2f);
        }

        private bool PushOutOfRect(ref Vector3 local, Rect rect, float pad, float preferredZSign, ref Vector3 worldNormal, ref float maxPen)
        {
            Rect exp = ExpandRect(rect, pad);
            if (!exp.Contains(new Vector2(local.x, local.z))) return false;

            float penFront = preferredZSign > 0f ? (exp.yMax - local.z) : (local.z - exp.yMin);
            float penLeft = local.x - exp.xMin;
            float penRight = exp.xMax - local.x;
            float penSide = Mathf.Min(penLeft, penRight);

            if (penFront <= penSide + 0.14f)
            {
                local.z = preferredZSign > 0f ? exp.yMax : exp.yMin;
                worldNormal = transform.TransformDirection(new Vector3(0f, 0f, preferredZSign)).normalized;
                maxPen = Mathf.Max(maxPen, penFront);
            }
            else if (penLeft < penRight)
            {
                local.x = exp.xMin;
                worldNormal = -transform.right;
                maxPen = Mathf.Max(maxPen, penLeft);
            }
            else
            {
                local.x = exp.xMax;
                worldNormal = transform.right;
                maxPen = Mathf.Max(maxPen, penRight);
            }
            return true;
        }

        private void OnDrawGizmos()
        {
            Gizmos.matrix = transform.localToWorldMatrix;
            Gizmos.color = new Color(0.15f, 0.85f, 0.45f, 0.35f);
            Vector3 aisleCenter = new Vector3((aisleXRange.x + aisleXRange.y) * 0.5f, floorY + 0.03f, (aisleZRange.x + aisleZRange.y) * 0.5f);
            Vector3 aisleSize = new Vector3(aisleXRange.y - aisleXRange.x, 0.05f, aisleZRange.y - aisleZRange.x);
            Gizmos.DrawWireCube(aisleCenter, aisleSize);

            Gizmos.color = new Color(0.9f, 0.25f, 0.25f, 0.45f);
            Gizmos.DrawWireCube(new Vector3(backBenchRect.center.x, floorY + 0.25f, backBenchRect.center.y), new Vector3(backBenchRect.width, 0.5f, backBenchRect.height));
            Gizmos.DrawWireCube(new Vector3(frontBenchRect.center.x, floorY + 0.25f, frontBenchRect.center.y), new Vector3(frontBenchRect.width, 0.5f, frontBenchRect.height));

            Gizmos.color = new Color(1f, 0.7f, 0.15f, 0.8f);
            for (int i = 0; i < fixedObstacles.Count; i++)
            {
                FixedObstacleData obs = fixedObstacles[i];
                Gizmos.DrawWireSphere(new Vector3(obs.localCenter.x, floorY + 0.35f, obs.localCenter.z), obs.radius);
            }

            for (int i = 0; i < seatSlots.Count; i++)
            {
                SeatSlot s = seatSlots[i];
                Gizmos.color = s.IsAvailable ? new Color(0.2f, 0.75f, 1f, 0.9f) : new Color(0.95f, 0.3f, 0.4f, 0.9f);
                Gizmos.DrawSphere(s.localCushionPos, 0.11f);
                Gizmos.DrawLine(s.localCushionPos, s.localCushionPos + s.localForward * 0.45f);
            }
        }
    }
}
