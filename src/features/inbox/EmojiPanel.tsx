// Lazy-loaded emoji picker (emoji-picker-react is ~300 KB, so it is split out of the inbox chunk).

import EmojiPicker, { EmojiStyle, Theme } from 'emoji-picker-react'
import { useTheme } from '@/app/theme'

export default function EmojiPanel({ onPick }: { onPick: (emoji: string) => void }) {
  const { resolved } = useTheme()
  return (
    <EmojiPicker
      theme={resolved === 'dark' ? Theme.DARK : Theme.LIGHT}
      emojiStyle={EmojiStyle.NATIVE}
      onEmojiClick={(e) => onPick(e.emoji)}
      lazyLoadEmojis
      skinTonesDisabled
      previewConfig={{ showPreview: false }}
      width={320}
      height={380}
    />
  )
}
