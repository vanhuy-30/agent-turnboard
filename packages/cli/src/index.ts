import { t } from '@turnboard/core'
import { main } from './main'
import { realSystem } from './system'

process.exitCode = await main(process.argv.slice(2), realSystem(import.meta.dirname, (lang, isYes) => t(lang, isYes ? 'cli.yes_no' : 'cli.no_yes')))
