using System.Collections.Generic;
using UnityEngine;

namespace SubwaySurvival.Passengers
{
    /// <summary>
    /// Safely bridges `PassengerStateMachine` and `PassengerMovementAndAvoidance` to Unity's `Animator`
    /// (`Speed`, `IsSitting`, `HitReaction`, `ActionType`) without writing raw bone rotations that cause
    /// twisted necks or floating poses across heterogeneous rigs. Also renders subtle upper-body bump recoil
    /// on a dedicated child visual pivot if assigned.
    /// </summary>
    [RequireComponent(typeof(PassengerStateMachine))]
    public class PassengerAnimationBridge : MonoBehaviour
    {
        private static readonly int HashSpeed = Animator.StringToHash("Speed");
        private static readonly int HashIsSitting = Animator.StringToHash("IsSitting");
        private static readonly int HashHitReaction = Animator.StringToHash("HitReaction");
        private static readonly int HashActionType = Animator.StringToHash("ActionType");

        [Header("References")]
        public Animator animator;
        public Transform visualPivot;

        [Header("Safe Grounding & Recoil")]
        public float speedDampTime = 0.12f;
        [Range(0.25f, 0.45f)] public float hitRecoilDuration = 0.34f;
        public float maxHitTiltDegrees = 11f;

        private HashSet<int> validParamHashes = new HashSet<int>();
        private bool animatorInspected;
        private float hitTimer;
        private Vector3 localHitAxis = Vector3.right;
        private float hitStrength;
        private Quaternion baseVisualLocalRot = Quaternion.identity;
        private Vector3 baseVisualLocalPos = Vector3.zero;

        private void Awake()
        {
            if (animator == null) animator = GetComponentInChildren<Animator>();
            if (visualPivot == null && transform.childCount > 0) visualPivot = transform.GetChild(0);

            if (visualPivot != null)
            {
                baseVisualLocalRot = visualPivot.localRotation;
                baseVisualLocalPos = visualPivot.localPosition;
            }

            CacheAnimatorParameters();
        }

        public void CacheAnimatorParameters()
        {
            validParamHashes.Clear();
            animatorInspected = true;

            if (animator == null || animator.runtimeAnimatorController == null) return;

            // Disable root motion so clips can never float the character into mid-air!
            animator.applyRootMotion = false;

            AnimatorControllerParameter[] parameters = animator.parameters;
            for (int i = 0; i < parameters.Length; i++)
            {
                validParamHashes.Add(parameters[i].nameHash);
            }
        }

        public void SyncAnimationState(PassengerStateMachine sm, PassengerMovementAndAvoidance mover, float dt)
        {
            if (!animatorInspected) CacheAnimatorParameters();

            bool sitting = sm != null && sm.IsSitting;
            float speed = (!sitting && mover != null) ? mover.HorizontalSpeed : 0f;
            int actionType = sm != null ? sm.currentActionType : 0;

            if (animator != null && animator.runtimeAnimatorController != null)
            {
                if (validParamHashes.Contains(HashIsSitting))
                {
                    animator.SetBool(HashIsSitting, sitting);
                }
                if (validParamHashes.Contains(HashSpeed))
                {
                    animator.SetFloat(HashSpeed, speed, speedDampTime, dt);
                }
                if (validParamHashes.Contains(HashActionType))
                {
                    animator.SetInteger(HashActionType, actionType);
                }
            }

            UpdateVisualPivotRecoilAndGrounding(sitting, dt);
        }

        public void TriggerHitReaction(Vector3 worldPushNormal, float normalizedIntensity)
        {
            if (animator != null && animator.runtimeAnimatorController != null && validParamHashes.Contains(HashHitReaction))
            {
                animator.SetTrigger(HashHitReaction);
            }

            Vector3 localPush = transform.InverseTransformDirection(worldPushNormal);
            localPush.y = 0f;
            if (localPush.sqrMagnitude < 0.001f) localPush = Vector3.back;
            localPush.Normalize();

            // Cross with up vector so character tilts away from impact direction naturally
            localHitAxis = Vector3.Cross(Vector3.up, localPush).normalized;
            hitStrength = Mathf.Clamp(normalizedIntensity, 0.35f, 1.0f);
            hitTimer = hitRecoilDuration;
        }

        private void UpdateVisualPivotRecoilAndGrounding(bool isSitting, float dt)
        {
            if (visualPivot == null) return;

            // Guarantee zero floating offset on visual child pivot
            visualPivot.localPosition = baseVisualLocalPos;

            if (!isSitting && hitTimer > 0f)
            {
                hitTimer = Mathf.Max(0f, hitTimer - dt);
                float t = 1f - (hitTimer / Mathf.Max(0.05f, hitRecoilDuration));
                float envelope = Mathf.Sin(t * Mathf.PI) * (1f - t * 0.35f);
                float angle = maxHitTiltDegrees * hitStrength * envelope;
                visualPivot.localRotation = baseVisualLocalRot * Quaternion.AngleAxis(angle, localHitAxis);
            }
            else
            {
                hitTimer = 0f;
                visualPivot.localRotation = Quaternion.Slerp(visualPivot.localRotation, baseVisualLocalRot, Mathf.Clamp01(dt * 12f));
            }
        }
    }
}
