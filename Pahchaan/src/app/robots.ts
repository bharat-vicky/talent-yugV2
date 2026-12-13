import { MetadataRoute } from 'next'
import { appUrl } from '@/lib/brand'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/pahchaan/verify/', '/pahchaan/certificates', '/pahchaan/api/certificates', '/pahchaan/api/certificate-verification/'],
    },
    sitemap: appUrl('/sitemap.xml'),
  }
}
