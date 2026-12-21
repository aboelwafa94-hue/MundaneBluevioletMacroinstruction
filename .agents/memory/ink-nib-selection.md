---
name: Ink nib selection
description: Preserve the last explicitly selected ink nib while switching drawing tools.
---

Switching between ink and other tools must not silently replace the user's selected ink nib. In particular, switching from an ink nib to pencil and back restores the same ink nib; only explicitly choosing another ink brush changes that remembered choice. Keep the remembered nib within the same document and input-source tool profile.

**Why:** The user expects choosing an ink nib such as a brush pen to remain their active ink style, rather than reverting to the default pen after switching tools.

**How to apply:** Update the remembered nib when an ink brush or pen preset is explicitly selected, preserve it through tool transitions and profile persistence, and verify the shared floating-toolbar and radial selection paths.
