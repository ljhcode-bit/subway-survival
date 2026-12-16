using System;
using UnityEngine;
using SubwaySurvival.Subway;

namespace SubwaySurvival.Passengers
{
    public enum PassengerState
    {
        Standing = 0,
        Walking = 1,
        Sitting = 2,
        Exiting = 3
    }

    /// <summary>
    /// Authoritative single-frame state machine (`Standing`, `Walking`, `Sitting`, `Exiting`)
    /// with >= 1.2s minimum transition cooldown lock to eliminate rapid toggling and jitter.
    /// </summary>
    public class PassengerStateMachine : MonoBehaviour
    {
        [Header("Identity")]
        public string modelId = "ped_01";
        public bool isPlayer;
        public float stamina = 100f;

        [Header("State & Cooldown Lock (>= 1.2s)")]
        [SerializeField] private PassengerState currentState = PassengerState.Standing;
        [Range(1.2f, 3.0f)] public float minStateCooldown = 1.35f;
        [SerializeField] private float cooldownRemaining;

        [Header("Seated Sub-BehaviorCycle")]
        public int currentActionType; // 0: Phone, 1: Book, 2: Doze, 3: LookAround
        private float subActionTimer = 6.5f;

        public SeatSlot AssignedSeat { get; private set; }
        public PassengerState CurrentState { get { return currentState; } }
        public bool IsSitting { get { return currentState == PassengerState.Sitting && AssignedSeat != null; } }
        public bool IsCooldownLocked { get { return cooldownRemaining > 0f; } }

        public event Action<PassengerState, PassengerState> OnStateChanged;

        private void Awake()
        {
            currentActionType = Mathf.Abs(GetInstanceID()) % 4;
            subActionTimer = 5.5f + (Mathf.Abs(GetInstanceID()) % 40) * 0.1f;
        }

        public void TickTimers(float dt)
        {
            if (cooldownRemaining > 0f)
            {
                cooldownRemaining = Mathf.Max(0f, cooldownRemaining - dt);
            }

            // Revoke stale seat if lock was externally cleared
            if (currentState == PassengerState.Sitting && (AssignedSeat == null || AssignedSeat.occupiedBy != gameObject))
            {
                AssignedSeat = null;
                ForceSetState(PassengerState.Standing, minStateCooldown);
            }

            if (IsSitting)
            {
                stamina = Mathf.Min(100f, stamina + 8.0f * dt);
                subActionTimer -= dt;
                if (subActionTimer <= 0f)
                {
                    currentActionType = (currentActionType + 1 + (UnityEngine.Random.Range(0, 2))) % 4;
                    subActionTimer = UnityEngine.Random.Range(5.5f, 9.5f);
                }
            }
            else if (currentState != PassengerState.Exiting)
            {
                stamina = Mathf.Max(0f, stamina - 2.6f * dt);
            }
        }

        /// <summary>
        /// Evaluates locomotion speed and updates `Standing` vs `Walking` using hysteresis + >= 1.2s cooldown lock.
        /// Never overrides `Sitting` or `Exiting`.
        /// </summary>
        public void UpdateLocomotionState(float horizontalSpeed, bool bypassCooldownForPlayer = true)
        {
            if (currentState == PassengerState.Sitting || currentState == PassengerState.Exiting)
            {
                return;
            }

            bool wantsWalk = currentState == PassengerState.Walking
                ? horizontalSpeed > 0.10f
                : horizontalSpeed > 0.25f;

            PassengerState target = wantsWalk ? PassengerState.Walking : PassengerState.Standing;
            if (target == currentState) return;

            if ((isPlayer && bypassCooldownForPlayer) || cooldownRemaining <= 0f)
            {
                ForceSetState(target, isPlayer ? 0.25f : minStateCooldown);
            }
        }

        public bool TrySitOnSeat(SeatSlot slot, Transform cabinRoot, bool forceBypassCooldown = false)
        {
            if (slot == null || !slot.IsAvailable || currentState == PassengerState.Exiting) return false;
            if (!forceBypassCooldown && !isPlayer && cooldownRemaining > 0f) return false;
            if (!slot.TryLock(gameObject)) return false;

            if (AssignedSeat != null && AssignedSeat != slot)
            {
                AssignedSeat.Release(gameObject);
            }

            AssignedSeat = slot;
            SnapToAssignedSeat(cabinRoot);
            currentActionType = (slot.slotIndex + Mathf.Abs(GetInstanceID())) % 4;
            ForceSetState(PassengerState.Sitting, Mathf.Max(1.2f, minStateCooldown));
            return true;
        }

        public bool TryStandUp(Transform cabinRoot, out Vector3 standWorldPos, bool force = false)
        {
            standWorldPos = transform.position;
            if (AssignedSeat == null && currentState != PassengerState.Sitting) return false;
            if (!force && !isPlayer && cooldownRemaining > 0f) return false;

            if (AssignedSeat != null)
            {
                standWorldPos = AssignedSeat.GetWorldStandFrontPosition(cabinRoot, 0.76f);
                AssignedSeat.Release(gameObject);
                AssignedSeat = null;
            }

            transform.position = standWorldPos;
            ForceSetState(PassengerState.Standing, Mathf.Max(1.2f, minStateCooldown));
            return true;
        }

        public void BeginExitingTrain(Transform cabinRoot)
        {
            if (AssignedSeat != null)
            {
                Vector3 exitStart = AssignedSeat.GetWorldStandFrontPosition(cabinRoot, 0.76f);
                AssignedSeat.Release(gameObject);
                AssignedSeat = null;
                transform.position = exitStart;
            }
            ForceSetState(PassengerState.Exiting, Mathf.Max(1.2f, minStateCooldown));
        }

        public void SnapToAssignedSeat(Transform cabinRoot)
        {
            if (AssignedSeat == null) return;
            Vector3 cushion = AssignedSeat.GetWorldCushionPosition(cabinRoot);
            Vector3 fwd = AssignedSeat.GetWorldForward(cabinRoot);
            float floorY = cabinRoot != null ? cabinRoot.position.y : 0f;

            // Keep root anchored to floorY beneath cushion front while visual/hips align cleanly to seat height!
            transform.position = new Vector3(cushion.x, floorY, cushion.z) + fwd * 0.08f;
            if (fwd.sqrMagnitude > 0.001f)
            {
                transform.rotation = Quaternion.LookRotation(fwd, Vector3.up);
            }
        }

        private void ForceSetState(PassengerState next, float lockDuration)
        {
            PassengerState prev = currentState;
            currentState = next;
            cooldownRemaining = Mathf.Max(cooldownRemaining, lockDuration);
            if (prev != next && OnStateChanged != null)
            {
                OnStateChanged.Invoke(prev, next);
            }
        }

        private void OnDisable()
        {
            if (AssignedSeat != null)
            {
                AssignedSeat.Release(gameObject);
                AssignedSeat = null;
            }
        }
    }
}
