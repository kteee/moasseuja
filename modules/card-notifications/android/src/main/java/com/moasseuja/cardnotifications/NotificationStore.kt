package com.moasseuja.cardnotifications

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

data class Captured(
  val id: Int,
  val packageName: String,
  val title: String,
  val body: String,
  val postedAt: Long,
)

/** 수집한 알림 원문을 폰 안에만 보관한다. 앱이 처리하고 나면 지운다. */
class NotificationStore private constructor(context: Context) :
  SQLiteOpenHelper(context, "card_notifications.db", null, 1) {

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE captured (
        id        INTEGER PRIMARY KEY AUTOINCREMENT,
        package   TEXT NOT NULL,
        title     TEXT NOT NULL,
        body      TEXT NOT NULL,
        posted_at INTEGER NOT NULL
      )
      """.trimIndent()
    )
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {}

  @Synchronized
  fun insert(packageName: String, title: String, body: String, postedAt: Long) {
    val db = writableDatabase

    // 같은 알림이 갱신되며 여러 번 올라오는 경우가 있어, 2분 안의 같은 내용은 한 번만 담는다.
    db.rawQuery(
      "SELECT 1 FROM captured WHERE package = ? AND body = ? AND posted_at > ? LIMIT 1",
      arrayOf(packageName, body, (postedAt - DUPLICATE_WINDOW_MS).toString())
    ).use { if (it.moveToFirst()) return }

    db.insert(
      "captured",
      null,
      ContentValues().apply {
        put("package", packageName)
        put("title", title)
        put("body", body)
        put("posted_at", postedAt)
      }
    )

    // 앱을 오래 안 열어도 끝없이 쌓이지 않게 최근 것만 남긴다.
    db.execSQL(
      "DELETE FROM captured WHERE id NOT IN (SELECT id FROM captured ORDER BY id DESC LIMIT $MAX_ROWS)"
    )
  }

  @Synchronized
  fun all(): List<Captured> {
    val rows = mutableListOf<Captured>()
    readableDatabase.rawQuery(
      "SELECT id, package, title, body, posted_at FROM captured ORDER BY posted_at DESC",
      null
    ).use { c ->
      while (c.moveToNext()) {
        rows.add(Captured(c.getInt(0), c.getString(1), c.getString(2), c.getString(3), c.getLong(4)))
      }
    }
    return rows
  }

  @Synchronized
  fun remove(ids: List<Int>) {
    if (ids.isEmpty()) return
    val marks = ids.joinToString(",") { "?" }
    writableDatabase.delete("captured", "id IN ($marks)", ids.map { it.toString() }.toTypedArray())
  }

  companion object {
    private const val DUPLICATE_WINDOW_MS = 2 * 60 * 1000L
    private const val MAX_ROWS = 300

    @Volatile
    private var instance: NotificationStore? = null

    fun get(context: Context): NotificationStore =
      instance ?: synchronized(this) {
        instance ?: NotificationStore(context.applicationContext).also { instance = it }
      }
  }
}

/** 어떤 앱의 알림을 지켜볼지. 목록은 앱(TypeScript)이 정해서 넘겨준다. */
object Prefs {
  private const val FILE = "card_notifications"
  private const val WATCHED = "watched_packages"

  fun watchedPackages(context: Context): Set<String> =
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
      .getStringSet(WATCHED, emptySet()) ?: emptySet()

  fun setWatchedPackages(context: Context, packages: List<String>) {
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
      .edit()
      .putStringSet(WATCHED, packages.toSet())
      .apply()
  }
}
