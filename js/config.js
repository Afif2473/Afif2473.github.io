// Edit these links in one place. Leave a value as '' to hide or disable its link.
export const CONFIG = {
  email: 'afifadam2473@gmail.com',
  github: 'https://github.com/Afif2473',
  linkedin: 'https://www.linkedin.com/in/afif-iqbal-adam',

  // Hosts without their own /api call the AWS one. The API must allow them (infra/apigw.tf, allow_origins).
  visitsApi: {
    'afif2473.github.io': 'https://d2ce95s9evgpmf.cloudfront.net/api/visits',
  },

  projects: {
    cloud: {
      repo: 'https://github.com/Afif2473/Afif2473.github.io',
      // Set to '' if the AWS copy is shut down: this hides the "View live" button.
      liveUrl: 'https://d2ce95s9evgpmf.cloudfront.net/',
    },
    arcade: {
      repo: 'https://github.com/Afif2473/arcade-portal',
      // Must be https: browsers block http pages embedded in an https site.
      liveUrl: 'https://arcadeportal.duckdns.org/',
    },
    bookRental: {
      repo: 'https://github.com/Afif2473/online-book-rental',
    },
    terraform: {
      repo: 'https://github.com/Afif2473/aws-3tier-wordpress-terraform',
    },
  },
};
