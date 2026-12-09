package com.abuelwafa.studio

import android.app.Activity
import android.os.Build
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

private const val LOCAL_NETWORK_PERMISSION = "android.permission.ACCESS_LOCAL_NETWORK"
private const val LOCAL_NETWORK_PERMISSION_ALIAS = "localNetwork"

@TauriPlugin(
  permissions = [
    Permission(
      strings = [LOCAL_NETWORK_PERMISSION],
      alias = LOCAL_NETWORK_PERMISSION_ALIAS,
    ),
  ],
)
class LocalNetworkPermissionPlugin(activity: Activity) : Plugin(activity) {
  @Command
  fun requestLocalNetworkAccess(invoke: Invoke) {
    if (Build.VERSION.SDK_INT < 37 || isLocalNetworkPermissionGranted()) {
      invoke.resolve(permissionResult(true))
      return
    }

    if (!isPermissionDeclared(LOCAL_NETWORK_PERMISSION_ALIAS)) {
      invoke.reject("إذن الوصول إلى الشبكة المحلية غير موجود في إعدادات التطبيق.")
      return
    }

    requestPermissionForAlias(
      LOCAL_NETWORK_PERMISSION_ALIAS,
      invoke,
      "onLocalNetworkPermissionResult",
    )
  }

  @PermissionCallback
  fun onLocalNetworkPermissionResult(invoke: Invoke) {
    invoke.resolve(permissionResult(isLocalNetworkPermissionGranted()))
  }

  private fun isLocalNetworkPermissionGranted(): Boolean =
    getPermissionState(LOCAL_NETWORK_PERMISSION_ALIAS) == PermissionState.GRANTED

  private fun permissionResult(granted: Boolean) = JSObject().apply {
    put("granted", granted)
  }
}
