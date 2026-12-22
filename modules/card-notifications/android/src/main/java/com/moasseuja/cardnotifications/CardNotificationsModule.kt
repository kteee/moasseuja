package com.moasseuja.cardnotifications

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** 앱(TypeScript)에서 부르는 창구. 권한 확인, 수집된 알림 읽기·지우기. */
class CardNotificationsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("CardNotifications")

    // 사용자가 설정에서 이 앱의 "알림 접근"을 켜 두었는지.
    Function("isEnabled") {
      val enabled =
        Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
          ?: ""
      enabled.split(":").any {
        ComponentName.unflattenFromString(it)?.packageName == context.packageName
      }
    }

    // 알림 접근을 켜는 시스템 설정 화면을 연다. (앱이 대신 켤 수는 없다)
    Function("openSettings") {
      context.startActivity(
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }

    Function("setWatchedPackages") { packages: List<String> ->
      Prefs.setWatchedPackages(context, packages)
    }

    AsyncFunction("getCaptured") {
      NotificationStore.get(context).all().map {
        mapOf(
          "id" to it.id,
          "packageName" to it.packageName,
          "title" to it.title,
          "body" to it.body,
          // JS 숫자로 안전하게 넘기려고 Double 로 바꾼다. (밀리초 시각)
          "postedAt" to it.postedAt.toDouble(),
        )
      }
    }

    AsyncFunction("remove") { ids: List<Int> ->
      NotificationStore.get(context).remove(ids)
    }
  }
}
