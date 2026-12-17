// Turns GraphQL pages into the dataset the cards are drawn from. Public data only.
import { FetchError } from './client.mjs';
import { DEFINITIONS, SCHEMA_VERSION } from './dataset.mjs';

export const PROFILE_QUERY = `
query Profile($login: String!) {
  user(login: $login) {
    followers { totalCount }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

export const REPOSITORIES_QUERY = `
query Repositories($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        name
        isFork
        isPrivate
        stargazerCount
        languages(first: 50) { pageInfo { hasNextPage endCursor } edges { size node { name } } }
      }
    }
  }
}`;

export const LANGUAGES_QUERY = `
query Languages($login: String!, $name: String!, $after: String) {
  repository(owner: $login, name: $name) {
    languages(first: 50, after: $after) { pageInfo { hasNextPage endCursor } edges { size node { name } } }
  }
}`;

const LEVELS = {
  NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4,
};
const MAX_PAGES = 100;

/** Follows a connection to its end. `load(cursor)` must return {pageInfo, ...}. */
async function pages(load) {
  const all = [];
  let cursor = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const connection = await load(cursor);
    if (!connection?.pageInfo) throw new FetchError('partial', 'A page of results is missing');
    all.push(connection);
    if (!connection.pageInfo.hasNextPage) return all;
    const next = connection.pageInfo.endCursor;
    if (!next || next === cursor) throw new FetchError('partial', 'Pagination did not advance');
    cursor = next;
  }
  throw new FetchError('partial', 'Too many pages of results');
}

export async function collect(graphql, { username, now = new Date() }) {
  const { user } = await graphql(PROFILE_QUERY, { login: username });
  if (!user) throw new FetchError('invalid', `User not found: ${username}`);

  const repositoryPages = await pages(async (after) =>
    (await graphql(REPOSITORIES_QUERY, { login: username, after })).user?.repositories);
  const repositories = repositoryPages.flatMap((page) => page.nodes);
  if (repositories.length !== repositoryPages[0].totalCount) {
    throw new FetchError('partial', 'The repository list is incomplete');
  }
  if (repositories.some((repo) => !repo || repo.isPrivate)) {
    throw new FetchError('partial', 'Unexpected private or unreadable repository in the results');
  }

  const owned = repositories.filter((repo) => !repo.isFork);
  const bytes = new Map();
  for (const repo of owned) {
    const connections = [repo.languages];
    if (repo.languages?.pageInfo.hasNextPage) {
      let first = repo.languages;
      connections.length = 0;
      connections.push(...await pages(async (after) => {
        if (after === null) return first;
        return (await graphql(LANGUAGES_QUERY, { login: username, name: repo.name, after })).repository?.languages;
      }));
    }
    for (const connection of connections) {
      if (!connection) throw new FetchError('partial', `Languages are missing for ${repo.name}`);
      for (const { size, node } of connection.edges) bytes.set(node.name, (bytes.get(node.name) ?? 0) + size);
    }
  }

  const collection = user.contributionsCollection;
  const calendar = collection.contributionCalendar;
  return {
    schema: SCHEMA_VERSION,
    source: 'github-graphql',
    username,
    fetchedAt: now.toISOString(),
    definitions: DEFINITIONS,
    contributions: {
      commits: collection.totalCommitContributions,
      pullRequests: collection.totalPullRequestContributions,
      issues: collection.totalIssueContributions,
      restricted: collection.restrictedContributionsCount,
      total: calendar.totalContributions,
      days: calendar.weeks.flatMap((week) => week.contributionDays)
        .map((day) => [day.date, day.contributionCount, LEVELS[day.contributionLevel]]),
    },
    totals: {
      stars: owned.reduce((sum, repo) => sum + repo.stargazerCount, 0),
      publicRepos: repositories.length,
      forks: repositories.length - owned.length,
      followers: user.followers.totalCount,
    },
    languages: [...bytes].map(([name, size]) => ({ name, bytes: size }))
      .sort((a, b) => b.bytes - a.bytes || (a.name < b.name ? -1 : 1)),
  };
}
