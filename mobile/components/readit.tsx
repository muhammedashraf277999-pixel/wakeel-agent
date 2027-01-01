import { Linking } from 'react-native'
import type { Book } from '../engine/lifts'
import { t } from '../lib/i18n'
import { Act } from './ui'

/** Opens the book itself where its owner offers it, and says how much of it is there. */
export const ReadIt = ({ book: { read: [kind, url] } }: { book: Book }) => <Act icon={kind === 'shop' ? 'cart' : 'book-outline'} onPress={() => void Linking.openURL(url)}
  title={kind === 'full' ? t('اقرا الكتاب كامل مجاناً', 'Read the whole book, free') : kind === 'part' ? t('اقرا جزء من الكتاب نفسه', 'Read a part of the book') : t('اشتري الكتاب الإلكتروني', 'Buy the e-book')} />
