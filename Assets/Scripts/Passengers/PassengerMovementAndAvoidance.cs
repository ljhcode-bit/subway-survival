using System.Collections.Generic;
using UnityEngine;
using SubwaySurvival.Subway;

namespace SubwaySurvival.Passengers
{
    /// <summary>
    /// Predictive Free-Space Steering Avoidance (~1.05m 9-ray feeler probe) + Unavoidable Collision Knockback & Dampening.
    /// Strictly excludes `Sitting` passengers from movement, steering, separation, and knockback.
    /// </summary>
    [RequireComponent(typeof(PassengerStateMachine))]
    public class PassengerMovementAndAvoidance : MonoBehaviour
    {
        private static readonly float[] CandidateAnglesDeg = new float[]
        {
            0f, 26f, -26f, 52f, -52f, 78f, -78f, 105f, -105f
        };

        [Header("Movement & Avoidance")]
        public float moveSpeed = 2.65f;
        public float turnSmoothSpeed = 9.0f;
        public float personalRadius = 0.29f;
        public float minPassengerSeparation = 0.58f;
        public float forwardProbeDistance = 1.05f;
        public float mass = 1.0f;

        [Header("Runtime Navigation")]
        public bool hasMoveTarget;
        public Vector3 moveTarget;

        private PassengerStateMachine stateMachine;
        private PassengerAnimationBridge animBridge;
        private Vector3 currentVelocity;
        private Vector3 knockbackVelocity;
        private Vector3 smoothedDesiredDir = Vector3.forward;
        private float bumpCooldownTimer;
        private float aiRetargetTimer;

        public Vector3 CurrentVelocity { get { return currentVelocity + knockbackVelocity; } }
        public float HorizontalSpeed
        {
            get
            {
                Vector3 v = CurrentVelocity;
                v.y = 0f;
                return v.magnitude;
            }
        }

        private void Awake()
        {
            stateMachine = GetComponent<PassengerStateMachine>();
            animBridge = GetComponent<PassengerAnimationBridge>();
            smoothedDesiredDir = transform.forward.sqrMagnitude > 0.01f ? transform.forward.normalized : Vector3.forward;
        }

        public void SetMoveTarget(Vector3 worldTarget)
        {
            moveTarget = worldTarget;
            hasMoveTarget = true;
        }

        public void ClearMoveTarget()
        {
            hasMoveTarget = false;
        }

        /// <summary>
        /// Step 1: Computes desired velocity (Player WASD or AI free-space steering avoidance) and integrates motion.
        /// Completely skipped when `Sitting`!
        /// </summary>
        public void StepMovementAndSteering(
            float dt,
            SubwaySpaceDefinition space,
            IReadOnlyList<PassengerMovementAndAvoidance> allPassengers)
        {
            if (bumpCooldownTimer > 0f) bumpCooldownTimer -= dt;

            // SITTING HARD LOCK: Zero velocity, zero steering, zero knockback, pinned to seat!
            if (stateMachine.IsSitting)
            {
                currentVelocity = Vector3.zero;
                knockbackVelocity = Vector3.zero;
                hasMoveTarget = false;
                if (space != null) stateMachine.SnapToAssignedSeat(space.transform);
                return;
            }

            // Decay physical knockback smoothly
            knockbackVelocity = Vector3.Lerp(knockbackVelocity, Vector3.zero, Mathf.Clamp01(dt * 7.5f));

            Vector3 desiredVelocity = Vector3.zero;

            if (stateMachine.isPlayer)
            {
                float h = Input.GetAxisRaw("Horizontal");
                float v = Input.GetAxisRaw("Vertical");
                Vector3 inputDir = new Vector3(h, 0f, v);
                if (inputDir.sqrMagnitude > 0.01f)
                {
                    inputDir.Normalize();
                    smoothedDesiredDir = Vector3.Slerp(smoothedDesiredDir, inputDir, Mathf.Clamp01(dt * 12f));
                    desiredVelocity = inputDir * moveSpeed;
                }

                // Player Space key: sit on nearest empty seat or stand up
                if (Input.GetKeyDown(KeyCode.Space) && space != null)
                {
                    SeatSlot free = space.FindNearestAvailableSeat(transform.position, 1.05f);
                    if (free != null && stateMachine.TrySitOnSeat(free, space.transform))
                    {
                        currentVelocity = Vector3.zero;
                        return;
                    }
                }
            }
            else
            {
                UpdateAutonomousGoal(dt, space);
                if (hasMoveTarget && space != null)
                {
                    desiredVelocity = ComputeFreeSpaceSteeredVelocity(dt, space, allPassengers);
                }
            }

            currentVelocity = Vector3.Lerp(currentVelocity, desiredVelocity, Mathf.Clamp01(dt * 8.5f));
            Vector3 totalVel = currentVelocity + knockbackVelocity;
            totalVel.y = 0f;

            Vector3 nextPos = transform.position + totalVel * dt;
            nextPos.y = space != null ? space.transform.position.y + space.floorY : 0f;
            transform.position = nextPos;

            if (currentVelocity.sqrMagnitude > 0.025f)
            {
                Quaternion targetRot = Quaternion.LookRotation(currentVelocity.normalized, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, Mathf.Clamp01(dt * turnSmoothSpeed));
            }
        }

        private void UpdateAutonomousGoal(float dt, SubwaySpaceDefinition space)
        {
            if (space == null) return;

            if (stateMachine.CurrentState == PassengerState.Exiting)
            {
                Vector3 local = space.transform.InverseTransformPoint(transform.position);
                Vector3 doorAisle = space.GetNearestDoorAisleEntry(transform.position);
                Vector3 doorExit = space.GetNearestDoorExitPoint(transform.position);
                Vector3 doorLocal = space.transform.InverseTransformPoint(doorExit);

                if (local.z > -1.8f && Mathf.Abs(local.x - doorLocal.x) > 0.45f)
                {
                    SetMoveTarget(doorAisle);
                }
                else
                {
                    SetMoveTarget(doorExit);
                }
                return;
            }

            // Try claiming a seat when already right in front of an available slot
            SeatSlot nearbyFree = space.FindNearestAvailableSeat(transform.position, 0.88f);
            if (nearbyFree != null && stateMachine.TrySitOnSeat(nearbyFree, space.transform))
            {
                ClearMoveTarget();
                return;
            }

            aiRetargetTimer -= dt;
            if (aiRetargetTimer > 0f && hasMoveTarget) return;
            aiRetargetTimer = UnityEngine.Random.Range(1.1f, 2.1f);

            SeatSlot bestOpen = space.FindNearestAvailableSeat(transform.position, 15f);
            if (bestOpen != null)
            {
                SetMoveTarget(bestOpen.GetWorldStandFrontPosition(space.transform, 0.76f));
            }
            else
            {
                // Hold a distinct strap/pole waiting anchor in central aisle so standing bots never pile onto one spot!
                int slotHash = Mathf.Abs(GetInstanceID()) % 5;
                float anchorX = -3.2f + slotHash * 1.6f;
                float anchorZ = (slotHash % 2 == 0) ? -0.32f : 0.32f;
                SetMoveTarget(space.transform.TransformPoint(new Vector3(anchorX, space.floorY, anchorZ)));
            }
        }

        /// <summary>
        /// Probes ~1.05m ahead across 9 steering directions (straight, left/right, diagonals) and steers smoothly
        /// toward the widest open corridor while throttling speed when congested.
        /// </summary>
        private Vector3 ComputeFreeSpaceSteeredVelocity(
            float dt,
            SubwaySpaceDefinition space,
            IReadOnlyList<PassengerMovementAndAvoidance> allPassengers)
        {
            Vector3 toGoal = moveTarget - transform.position;
            toGoal.y = 0f;
            float distToGoal = toGoal.magnitude;
            if (distToGoal < 0.22f)
            {
                return Vector3.zero;
            }

            Vector3 goalDir = toGoal / distToGoal;
            float probeDist = Mathf.Clamp(distToGoal, 0.55f, forwardProbeDistance);

            float straightClearance = EvaluateRayClearance(goalDir, probeDist, space, allPassengers);
            Vector3 chosenDir = goalDir;
            float chosenClearance = straightClearance;

            float sideBias = ((Mathf.Abs(GetInstanceID()) % 2) == 0 ? 1f : -1f) * 0.04f;

            if (straightClearance < 0.54f)
            {
                float bestScore = -999f;
                for (int i = 0; i < CandidateAnglesDeg.Length; i++)
                {
                    float ang = CandidateAnglesDeg[i];
                    Vector3 candDir = Quaternion.Euler(0f, ang, 0f) * goalDir;
                    float clr = EvaluateRayClearance(candDir, probeDist, space, allPassengers);
                    float goalAlign = Vector3.Dot(candDir, goalDir) * 0.28f;
                    float inertiaAlign = Vector3.Dot(candDir, smoothedDesiredDir) * 0.16f;
                    float score = clr * 1.45f + goalAlign + inertiaAlign + Mathf.Sign(ang) * sideBias;

                    if (score > bestScore)
                    {
                        bestScore = score;
                        chosenDir = candDir;
                        chosenClearance = clr;
                    }
                }
            }

            smoothedDesiredDir = Vector3.Slerp(smoothedDesiredDir, chosenDir, Mathf.Clamp01(dt * 8.5f)).normalized;

            // Congestion throttle: wait or slow down gently if all forward paths are blocked
            float throttle = 1f;
            if (chosenClearance < 0.14f && stateMachine.CurrentState != PassengerState.Exiting)
            {
                throttle = 0.08f;
            }
            else if (chosenClearance < 0.46f)
            {
                throttle = Mathf.Lerp(0.28f, 1f, (chosenClearance - 0.14f) / 0.32f);
            }

            float arrivalScale = distToGoal < 0.72f ? Mathf.Clamp01((distToGoal - 0.14f) / 0.58f) : 1f;
            return smoothedDesiredDir * (moveSpeed * throttle * arrivalScale);
        }

        private float EvaluateRayClearance(
            Vector3 dir,
            float probeDist,
            SubwaySpaceDefinition space,
            IReadOnlyList<PassengerMovementAndAvoidance> allPassengers)
        {
            Vector3 p1 = transform.position + dir * (probeDist * 0.52f);
            Vector3 p2 = transform.position + dir * probeDist;

            float c1 = space.EvaluateStaticClearanceAtWorldPoint(p1, personalRadius);
            float c2 = space.EvaluateStaticClearanceAtWorldPoint(p2, personalRadius);
            float minClr = Mathf.Min(c1, c2);

            if (allPassengers != null)
            {
                for (int i = 0; i < allPassengers.Count; i++)
                {
                    PassengerMovementAndAvoidance other = allPassengers[i];
                    if (other == null || other == this || !other.gameObject.activeInHierarchy) continue;

                    Vector3 toOther = other.transform.position - transform.position;
                    toOther.y = 0f;
                    if (toOther.sqrMagnitude > (probeDist + 0.75f) * (probeDist + 0.75f)) continue;
                    if (Vector3.Dot(toOther, dir) < -0.15f) continue;

                    float pad = other.stateMachine.IsSitting ? 0.66f : Mathf.Max(minPassengerSeparation, personalRadius + other.personalRadius);
                    float d1 = Vector2.Distance(new Vector2(p1.x, p1.z), new Vector2(other.transform.position.x, other.transform.position.z)) - pad;
                    float d2 = Vector2.Distance(new Vector2(p2.x, p2.z), new Vector2(other.transform.position.x, other.transform.position.z)) - pad;
                    minClr = Mathf.Min(minClr, Mathf.Min(d1, d2));
                }
            }

            return Mathf.Clamp(minClr, -0.35f, 1.6f);
        }

        public void ApplyUnavoidableBump(Vector3 worldPushNormal, float impulseSpeed, float overlapDepth)
        {
            if (stateMachine.IsSitting) return;

            currentVelocity *= 0.62f;
            knockbackVelocity += worldPushNormal * Mathf.Clamp(impulseSpeed, 0.35f, 2.2f);

            if (bumpCooldownTimer <= 0f && (impulseSpeed > 0.42f || overlapDepth > 0.03f))
            {
                bumpCooldownTimer = 0.28f;
                if (animBridge != null)
                {
                    animBridge.TriggerHitReaction(worldPushNormal, Mathf.Clamp01(impulseSpeed * 0.65f));
                }
            }
        }

        /// <summary>
        /// Step 2 (Global Solver): Resolves unavoidable overlaps among standing/walking passengers + static obstacles,
        /// applying velocity damping, short knockback, and upper-body stagger reaction. Sitting passengers never move.
        /// </summary>
        public static void ResolveAllCollisions(
            IReadOnlyList<PassengerMovementAndAvoidance> passengers,
            SubwaySpaceDefinition space)
        {
            if (passengers == null || space == null) return;

            for (int iter = 0; iter < 3; iter++)
            {
                for (int i = 0; i < passengers.Count; i++)
                {
                    PassengerMovementAndAvoidance a = passengers[i];
                    if (a == null || !a.gameObject.activeInHierarchy || a.stateMachine.IsSitting) continue;

                    for (int j = 0; j < passengers.Count; j++)
                    {
                        if (i == j) continue;
                        PassengerMovementAndAvoidance b = passengers[j];
                        if (b == null || !b.gameObject.activeInHierarchy) continue;

                        bool bSeated = b.stateMachine.IsSitting;
                        if (!bSeated && j < i) continue; // Pairwise once for two movers

                        Vector3 diff = a.transform.position - b.transform.position;
                        diff.y = 0f;
                        float dist = diff.magnitude;
                        float minD = bSeated
                            ? 0.68f
                            : Mathf.Max(a.minPassengerSeparation, a.personalRadius + b.personalRadius);

                        if (dist < minD)
                        {
                            Vector3 n = dist > 0.001f ? (diff / dist) : Vector3.forward;
                            float over = minD - dist;

                            if (bSeated)
                            {
                                // Seated passenger is immovable; push standing mover cleanly outside!
                                a.transform.position += n * over;
                                if (iter == 0)
                                {
                                    float into = -Vector3.Dot(a.CurrentVelocity, n);
                                    if (into > 0.15f || over > 0.035f)
                                    {
                                        a.ApplyUnavoidableBump(n, into * 0.55f + 0.45f, over);
                                    }
                                }
                            }
                            else
                            {
                                float totalMass = Mathf.Max(0.2f, a.mass + b.mass);
                                float ratioA = b.mass / totalMass;
                                float ratioB = a.mass / totalMass;

                                a.transform.position += n * (over * ratioA);
                                b.transform.position -= n * (over * ratioB);

                                if (iter == 0)
                                {
                                    float closing = Vector3.Dot(b.CurrentVelocity - a.CurrentVelocity, n);
                                    if (closing > 0.12f || over > 0.035f)
                                    {
                                        float kb = Mathf.Clamp(closing * 0.6f + over * 3.0f, 0.45f, 1.9f);
                                        a.ApplyUnavoidableBump(n, kb * ratioA * 1.4f, over);
                                        b.ApplyUnavoidableBump(-n, kb * ratioB * 1.4f, over);
                                    }
                                }
                            }
                        }
                    }

                    // Resolve cabin walls, benches, closed doors, and vertical poles
                    Vector3 pos = a.transform.position;
                    Vector3 wallNormal;
                    float wallPen;
                    if (space.ClampAndResolveStaticObstacles(ref pos, a.personalRadius, out wallNormal, out wallPen))
                    {
                        a.transform.position = pos;
                        if (iter == 0 && wallNormal.sqrMagnitude > 0.01f)
                        {
                            float intoWall = -Vector3.Dot(a.CurrentVelocity, wallNormal);
                            if (intoWall > 0.25f)
                            {
                                a.ApplyUnavoidableBump(wallNormal, intoWall * 0.55f + 0.35f, wallPen);
                            }
                        }
                    }
                }
            }
        }
    }
}
