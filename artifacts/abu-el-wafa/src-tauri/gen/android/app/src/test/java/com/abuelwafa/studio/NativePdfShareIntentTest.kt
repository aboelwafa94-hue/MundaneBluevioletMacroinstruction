package com.abuelwafa.studio

import android.content.Intent
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativePdfShareIntentTest {
  @Test
  fun acceptsSendAndViewPdfActionsOnly() {
    assertTrue(NativePdfShareActivity.supportsOpenAction(Intent.ACTION_SEND))
    assertTrue(NativePdfShareActivity.supportsOpenAction(Intent.ACTION_VIEW))
    assertFalse(NativePdfShareActivity.supportsOpenAction(Intent.ACTION_SEND_MULTIPLE))
    assertFalse(NativePdfShareActivity.supportsOpenAction(null))
  }
}
