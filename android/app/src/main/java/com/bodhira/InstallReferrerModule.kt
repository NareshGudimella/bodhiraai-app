package com.bodhira

import android.os.Handler
import android.os.Looper
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.atomic.AtomicBoolean

// not in legacy (2026-12-05): Play Install Referrer (school + referral code from /get-app).
class InstallReferrerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "InstallReferrerModule"

    /** Resolves the referrer string, or null on any error / unsupported / not from Play / timeout. */
    @ReactMethod
    fun getInstallReferrer(promise: Promise) {
        val done = AtomicBoolean(false)
        var client: InstallReferrerClient? = null
        val handler = Handler(Looper.getMainLooper())

        fun finish(value: String?) {
            if (!done.compareAndSet(false, true)) return
            handler.removeCallbacksAndMessages(null)
            try { client?.endConnection() } catch (_: Exception) { /* already closed */ }
            promise.resolve(value)
        }

        try {
            client = InstallReferrerClient.newBuilder(reactApplicationContext).build()
            handler.postDelayed({ finish(null) }, TIMEOUT_MS)
            client.startConnection(object : InstallReferrerStateListener {
                override fun onInstallReferrerSetupFinished(responseCode: Int) {
                    if (responseCode != InstallReferrerClient.InstallReferrerResponse.OK) return finish(null)
                    try {
                        finish(client?.installReferrer?.installReferrer)
                    } catch (_: Exception) {
                        finish(null)
                    }
                }

                override fun onInstallReferrerServiceDisconnected() = finish(null)
            })
        } catch (_: Exception) {
            finish(null)
        }
    }

    private companion object {
        const val TIMEOUT_MS = 8000L
    }
}
