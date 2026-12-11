import { tokenize, type OperatingSystem } from '@nexo/domain'
import MiniSearch from 'minisearch'
import { ARTICLES, type Article } from './articles'

export { ARTICLES, type Article }

const index = new MiniSearch<Article>({
  fields: ['title', 'keywords', 'body'],
  tokenize: (text) => [...tokenize(text)],
  searchOptions: { boost: { title: 3, keywords: 2 }, fuzzy: 0.2, prefix: true },
})
index.addAll(ARTICLES)

const byId = new Map(ARTICLES.map((article) => [article.id, article]))

export interface ArticleMatch {
  article: Article
  score: number
  appliesToUser: boolean
}

/** Searches the help center; `appliesToUser` is false when the article excludes the user's OS. */
export function searchArticles(
  query: string,
  { os, limit = 3 }: { os?: OperatingSystem | undefined; limit?: number } = {},
): ArticleMatch[] {
  return index
    .search(query)
    .slice(0, limit)
    .flatMap((result) => {
      const article = byId.get(String(result.id))
      if (!article) return []
      const appliesToUser = !os || !article.appliesTo || article.appliesTo.os.includes(os)
      return [{ article, score: result.score, appliesToUser }]
    })
}

/** Looks up a help center article by id. */
export function getArticle(id: string): Article | undefined {
  return byId.get(id)
}
