using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace Supplyline.View
{
    /// <summary>입력 한곳 모음. 프로젝트 설정이 새 Input System 이든 예전 방식이든 동작한다.</summary>
    public static class GameInput
    {
#if ENABLE_INPUT_SYSTEM
        static bool Key(Key k) { return Keyboard.current != null && Keyboard.current[k].isPressed; }
        static bool Down(Key k) { return Keyboard.current != null && Keyboard.current[k].wasPressedThisFrame; }

        public static Vector2 Move()
        {
            float x = (Key(UnityEngine.InputSystem.Key.D) ? 1 : 0) - (Key(UnityEngine.InputSystem.Key.A) ? 1 : 0);
            float y = (Key(UnityEngine.InputSystem.Key.W) ? 1 : 0) - (Key(UnityEngine.InputSystem.Key.S) ? 1 : 0);
            return new Vector2(x, y);
        }
        public static bool Fire() { return Mouse.current != null && Mouse.current.leftButton.isPressed; }
        public static Vector2 Pointer() { return Mouse.current != null ? Mouse.current.position.ReadValue() : Vector2.zero; }
        public static float Scroll() { return Mouse.current != null ? Mathf.Clamp(Mouse.current.scroll.ReadValue().y, -1f, 1f) : 0f; }
        public static bool ToggleSpectate() { return Down(UnityEngine.InputSystem.Key.Tab); }
        public static bool NextUnit() { return Down(UnityEngine.InputSystem.Key.F); }
        public static bool CycleTime() { return Down(UnityEngine.InputSystem.Key.F2); }
        public static bool Restart() { return Down(UnityEngine.InputSystem.Key.R); }
        public static bool Faster() { return Down(UnityEngine.InputSystem.Key.Equals); }
        public static bool Slower() { return Down(UnityEngine.InputSystem.Key.Minus); }
        public static bool Use() { return Down(UnityEngine.InputSystem.Key.E); }
        public static bool Work() { return Key(UnityEngine.InputSystem.Key.Q); }
        public static bool Redeploy() { return Down(UnityEngine.InputSystem.Key.Space); }
        public static bool ToggleFeel() { return Down(UnityEngine.InputSystem.Key.F1); }
        public static bool SquadGo() { return Down(UnityEngine.InputSystem.Key.G); }
        public static bool SquadFollow() { return Down(UnityEngine.InputSystem.Key.H); }
        public static bool Pause() { return Down(UnityEngine.InputSystem.Key.Escape) || Down(UnityEngine.InputSystem.Key.P); }
        public static bool Menu() { return Down(UnityEngine.InputSystem.Key.M); }
        public static bool Confirm() { return Down(UnityEngine.InputSystem.Key.Enter) || Down(UnityEngine.InputSystem.Key.NumpadEnter); }
        public static bool Sprint() { return Key(UnityEngine.InputSystem.Key.LeftShift) || Key(UnityEngine.InputSystem.Key.RightShift); }
        public static bool ToggleProne() { return Down(UnityEngine.InputSystem.Key.C) || Down(UnityEngine.InputSystem.Key.Z); }
        public static int Equip()
        {
            if (Down(UnityEngine.InputSystem.Key.Digit1)) return 1;
            if (Down(UnityEngine.InputSystem.Key.Digit2)) return 2;
            if (Down(UnityEngine.InputSystem.Key.Digit3)) return 3;
            if (Down(UnityEngine.InputSystem.Key.Digit4)) return 4;
            return 0;
        }
#else
        public static Vector2 Move()
        {
            float x = (Input.GetKey(KeyCode.D) ? 1 : 0) - (Input.GetKey(KeyCode.A) ? 1 : 0);
            float y = (Input.GetKey(KeyCode.W) ? 1 : 0) - (Input.GetKey(KeyCode.S) ? 1 : 0);
            return new Vector2(x, y);
        }
        public static bool Fire() { return Input.GetMouseButton(0); }
        public static Vector2 Pointer() { return Input.mousePosition; }
        public static float Scroll() { return Mathf.Clamp(Input.mouseScrollDelta.y, -1f, 1f); }
        public static bool ToggleSpectate() { return Input.GetKeyDown(KeyCode.Tab); }
        public static bool NextUnit() { return Input.GetKeyDown(KeyCode.F); }
        public static bool Restart() { return Input.GetKeyDown(KeyCode.R); }
        public static bool Faster() { return Input.GetKeyDown(KeyCode.Equals); }
        public static bool Slower() { return Input.GetKeyDown(KeyCode.Minus); }
        public static bool Use() { return Input.GetKeyDown(KeyCode.E); }
        public static bool Work() { return Input.GetKey(KeyCode.Q); }
        public static bool Redeploy() { return Input.GetKeyDown(KeyCode.Space); }
        public static bool ToggleFeel() { return Input.GetKeyDown(KeyCode.F1); }
        public static bool CycleTime() { return Input.GetKeyDown(KeyCode.F2); }
        public static bool SquadGo() { return Input.GetKeyDown(KeyCode.G); }
        public static bool SquadFollow() { return Input.GetKeyDown(KeyCode.H); }
        public static bool Pause() { return Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P); }
        public static bool Menu() { return Input.GetKeyDown(KeyCode.M); }
        public static bool Confirm() { return Input.GetKeyDown(KeyCode.Return) || Input.GetKeyDown(KeyCode.KeypadEnter); }
        public static bool Sprint() { return Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift); }
        public static bool ToggleProne() { return Input.GetKeyDown(KeyCode.C) || Input.GetKeyDown(KeyCode.Z); }
        public static int Equip()
        {
            if (Input.GetKeyDown(KeyCode.Alpha1)) return 1;
            if (Input.GetKeyDown(KeyCode.Alpha2)) return 2;
            if (Input.GetKeyDown(KeyCode.Alpha3)) return 3;
            if (Input.GetKeyDown(KeyCode.Alpha4)) return 4;
            return 0;
        }
#endif
    }
}
