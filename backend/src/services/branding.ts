import { db } from '../database/connection';

export const defaults = {
    loginTitle: 'Login to Your Account',
    loginIntro: 'Welcome back! Please login to continue.',
    registerTitle: 'Create Account',
    cta: 'Get Started',
    subtitle: 'Premium Hosting',
    tagline: 'Minecraft & Python Bot Hosting',
    welcome: 'Welcome Back,',
    intro: 'Your Minecraft & Python Bot Hosting Panel',
    discord: 'kinggamer.xyz',
    support: '',
    docs: '',
    billing: '',
    logo: '/royal/crown.svg',
    favicon: '/royal/crown.svg',
    background: '/royal/night.webp',
    banner: '/royal/banner.webp',
    accent: '#8500ff',
    registration: '1',
    minecraft: 'Minecraft Servers',
    bots: 'Python Bots',
    announcement: '',
    host: '',
    dnsSuffix: '',
};
export type Branding = typeof defaults;
const images = ['logo', 'favicon', 'background', 'banner'];
export function parseBrand(input: Record<string, unknown>) {
    const result = { ...defaults };
    for (const field of Object.keys(defaults) as (keyof Branding)[]) {
        const raw = input[field];
        if (raw == null) continue;
        const value = String(raw).trim() || defaults[field];
        if (images.includes(field) || ['support', 'docs', 'billing'].includes(field)) {
            if (value && !/^https:\/\/[^\s"'<>]+$/i.test(value) && !/^\/[a-z0-9_./-]+$/i.test(value))
                throw Error('Use an HTTPS URL or a local image path for ' + field + '.');
            if (value.startsWith('//') || value.includes('..') || value.length > 1024)
                throw Error('Invalid URL for ' + field);
            if (/^https:/i.test(value) && new URL(value).protocol !== 'https:') throw Error('Invalid URL.');
        } else if (field === 'accent') {
            if (!/^#[\da-f]{6}$/i.test(value)) throw Error('Choose a valid accent color.');
        } else if (value.length > (field === 'announcement' ? 300 : 100))
            throw Error('Text is too long for ' + field);
        if (field === 'registration' && value !== '0' && value !== '1')
            throw Error('Invalid registration setting.');
        if (
            field === 'dnsSuffix' &&
            value &&
            !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value)
        )
            throw Error('Use a DNS suffix like mc.example.com.');
        result[field] = value;
    }
    return result;
}
export async function branding(): Promise<Branding> {
    const row = await db.queryOne<{ value: string }>("SELECT value FROM settings WHERE `key`='settings:royal'");
    return { ...defaults, ...JSON.parse(row?.value || '{}') };
}
