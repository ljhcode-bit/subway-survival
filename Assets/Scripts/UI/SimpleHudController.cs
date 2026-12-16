using UnityEngine;
using UnityEngine.UI;
using SubwaySurvival.Core;
using SubwaySurvival.Passengers;
using SubwaySurvival.Subway;

namespace SubwaySurvival.UI
{
    /// <summary>
    /// Minimal, clean Line-2 HUD Controller displaying current station route, phase timer,
    /// active commuter count, available seats, player state/stamina, and compact control hints.
    /// Zero floating speech-bubble clutter.
    /// </summary>
    public class SimpleHudController : MonoBehaviour
    {
        [Header("References")]
        public GameLoopManager gameLoop;
        public SubwaySpaceDefinition subwaySpace;

        [Header("Optional uGUI Text Bindings (Auto-Fallback if Unassigned)")]
        public Text headerStatusText;
        public Text playerStatusText;
        public Text controlsHintText;

        [Header("Fallback OnGUI Toggle")]
        public bool drawCleanFallbackHudIfNoCanvas = true;

        private GUIStyle pillStyle;
        private GUIStyle subStyle;

        private void Start()
        {
            if (gameLoop == null) gameLoop = FindObjectOfType<GameLoopManager>();
            if (subwaySpace == null) subwaySpace = FindObjectOfType<SubwaySpaceDefinition>();

            if (controlsHintText != null)
            {
                controlsHintText.text = "[WASD] 이동  ·  [SPACE] 빈 좌석 착석 / 기립";
            }
        }

        private void Update()
        {
            if (gameLoop == null) return;

            int openSeats = subwaySpace != null ? subwaySpace.GetAvailableSeatCount() : 0;
            string phaseKor = GetKoreanPhaseLabel(gameLoop.CurrentPhase);
            string topLine = string.Format(
                "2호선  {0}   |   {1} {2:0.0}s   |   승객 {3}명 · 잔여 좌석 {4}석",
                gameLoop.CurrentRouteDisplayName,
                phaseKor,
                Mathf.Max(0f, gameLoop.PhaseTimeRemaining),
                gameLoop.ActivePassengerCount,
                openSeats);

            if (headerStatusText != null)
            {
                headerStatusText.text = topLine;
            }

            if (playerStatusText != null && gameLoop.PlayerPassenger != null)
            {
                PassengerStateMachine p = gameLoop.PlayerPassenger;
                playerStatusText.text = string.Format(
                    "내 상태: {0}   |   다리 체력: {1:0}%",
                    GetKoreanPassengerState(p.CurrentState),
                    p.stamina);
            }
        }

        private void OnGUI()
        {
            if (!drawCleanFallbackHudIfNoCanvas || headerStatusText != null || gameLoop == null) return;

            EnsureStyles();

            int openSeats = subwaySpace != null ? subwaySpace.GetAvailableSeatCount() : 0;
            string phaseKor = GetKoreanPhaseLabel(gameLoop.CurrentPhase);
            string topSummary = string.Format(
                "2호선  {0}  |  {1} {2:0.0}s  |  승객 {3}명 · 잔여 좌석 {4}석",
                gameLoop.CurrentRouteDisplayName,
                phaseKor,
                Mathf.Max(0f, gameLoop.PhaseTimeRemaining),
                gameLoop.ActivePassengerCount,
                openSeats);

            float topW = 640f;
            GUI.Box(new Rect((Screen.width - topW) * 0.5f, 16f, topW, 40f), topSummary, pillStyle);

            if (gameLoop.PlayerPassenger != null)
            {
                PassengerStateMachine p = gameLoop.PlayerPassenger;
                string pText = string.Format(
                    "ME ({0})  |  다리 체력 {1:0}%",
                    GetKoreanPassengerState(p.CurrentState),
                    p.stamina);
                GUI.Box(new Rect(20f, Screen.height - 64f, 280f, 42f), pText, pillStyle);
            }

            GUI.Label(
                new Rect(Screen.width - 330f, Screen.height - 44f, 310f, 28f),
                "[WASD] 이동 · [SPACE] 착석 / 기립",
                subStyle);
        }

        private void EnsureStyles()
        {
            if (pillStyle != null) return;

            pillStyle = new GUIStyle(GUI.skin.box)
            {
                alignment = TextAnchor.MiddleCenter,
                fontSize = 14,
                fontStyle = FontStyle.Bold
            };
            pillStyle.normal.textColor = new Color(0.95f, 0.97f, 1f);

            subStyle = new GUIStyle(GUI.skin.label)
            {
                alignment = TextAnchor.MiddleRight,
                fontSize = 13,
                fontStyle = FontStyle.Bold
            };
            subStyle.normal.textColor = new Color(0.88f, 0.92f, 0.96f);
        }

        private static string GetKoreanPhaseLabel(StationPhase phase)
        {
            switch (phase)
            {
                case StationPhase.Drive: return "주행 중";
                case StationPhase.Brake: return "감속 주의";
                case StationPhase.Stop: return "정차·문 열림";
                case StationPhase.Depart: return "출발";
                default: return "운행";
            }
        }

        private static string GetKoreanPassengerState(PassengerState state)
        {
            switch (state)
            {
                case PassengerState.Sitting: return "착석";
                case PassengerState.Walking: return "이동";
                case PassengerState.Exiting: return "하차";
                default: return "입석";
            }
        }
    }
}
