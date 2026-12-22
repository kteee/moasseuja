package com.moasseuja.cardnotifications

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

/**
 * 다른 앱의 알림 중 "결제 알림처럼 보이는 것"만 골라 폰 안 DB 에 쌓는다.
 *
 * 여기서는 수집만 한다. 금액·가맹점 해석은 앱(TypeScript)이 열릴 때 한다.
 * 그래야 카드사가 알림 문구를 바꿔도 다시 빌드하지 않고 고칠 수 있다.
 */
class CardNotificationListener : NotificationListenerService() {

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val posted = sbn ?: return
    try {
      // 1) 지켜보기로 한 앱(카드·은행 앱)의 알림만 본다.
      if (posted.packageName !in Prefs.watchedPackages(applicationContext)) return

      val notification = posted.notification ?: return
      // 여러 알림을 묶어 보여주는 요약 알림은 내용이 겹치므로 건너뛴다.
      if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

      val extras = notification.extras ?: return
      val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
      val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
      val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
      val body = (bigText ?: text).orEmpty()

      // 2) 금액과 결제 관련 낱말이 둘 다 있어야 저장한다. 광고·이벤트 알림은 여기서 걸러진다.
      if (!PaymentFilter.looksLikePayment("$title $body")) return

      NotificationStore.get(applicationContext)
        .insert(posted.packageName, title, body, posted.postTime)
    } catch (e: Exception) {
      // 알림 하나를 놓치더라도 서비스가 죽으면 안 된다.
      Log.w("CardNotifications", "failed to capture notification", e)
    }
  }
}

object PaymentFilter {
  private val amount = Regex("""[0-9][0-9,]*\s*원""")
  private val keywords = listOf("승인", "결제", "출금", "입금", "취소", "사용", "이체")

  // 광고 표시가 붙은 알림은 금액과 결제 낱말이 있어도 결제가 아니다.
  private val ad = Regex("""[(\[]\s*광고\s*[)\]]""")

  fun looksLikePayment(text: String): Boolean =
    !ad.containsMatchIn(text) && amount.containsMatchIn(text) && keywords.any { text.contains(it) }
}
