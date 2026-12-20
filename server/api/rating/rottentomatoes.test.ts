import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import type { AxiosInstance } from 'axios';

import RottenTomatoes from '@server/api/rating/rottentomatoes';

function getAxios(api: RottenTomatoes): AxiosInstance {
  return (api as unknown as { axios: AxiosInstance }).axios;
}

describe('RottenTomatoes ratings', () => {
  afterEach(() => mock.restoreAll());

  it('uses normalized alternate titles when selecting the best match', async () => {
    const api = new RottenTomatoes();
    mock.method(getAxios(api), 'post', async () => ({
      data: {
        results: [
          {
            index: 'content_rt',
            hits: [
              {
                emsId: 'alternate-match',
                emsVersionId: 'alternate-match-version',
                tmsId: 'alternate-match-tms',
                type: 'movie',
                title: 'Unrelated Movie',
                aka: ['Not the title', 'The Café!'],
                titles: ['Also not the title'],
                description: '',
                releaseYear: 2020,
                rating: '',
                genres: [],
                updateDate: '',
                isEmsSearchable: true,
                rtId: 1,
                vanity: 'alternate-match',
                posterImageUrl: '',
                rottenTomatoes: {
                  audienceScore: 80,
                  criticsIconUrl: '',
                  wantToSeeCount: 0,
                  audienceIconUrl: '',
                  scoreSentiment: 'positive',
                  certifiedFresh: true,
                  criticsScore: 90,
                },
              },
              {
                emsId: 'title-match',
                emsVersionId: 'title-match-version',
                tmsId: 'title-match-tms',
                type: 'movie',
                title: 'The Cafes',
                description: '',
                releaseYear: 2020,
                rating: '',
                genres: [],
                updateDate: '',
                isEmsSearchable: true,
                rtId: 2,
                vanity: 'title-match',
                posterImageUrl: '',
                rottenTomatoes: {
                  audienceScore: 75,
                  criticsIconUrl: '',
                  wantToSeeCount: 0,
                  audienceIconUrl: '',
                  scoreSentiment: 'positive',
                  certifiedFresh: false,
                  criticsScore: 70,
                },
              },
            ],
          },
        ],
      },
    }));

    const result = await api.getMovieRatings('The Café!', 2020);

    assert.equal(result?.title, 'Unrelated Movie');
    assert.equal(
      result?.url,
      'https://www.rottentomatoes.com/m/alternate-match'
    );
  });
});
