#!/usr/bin/env python3
"""Validate relationships that recurring updates must preserve across all tabs."""
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / 'site-data.json').read_text())
updates = json.loads((ROOT / 'site-updates.json').read_text())
errors = []


def require(condition, message):
    if not condition:
        errors.append(message)


def unique(records, label):
    ids = [item['id'] for item in records]
    require(len(ids) == len(set(ids)), label + ': duplicate IDs')
    return set(ids)


def timestamp(value, label):
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
        require(parsed.utcoffset() is not None, label + ': timezone required')
        require(parsed <= datetime.now(timezone.utc), label + ': future check time')
    except (ValueError, TypeError, AttributeError):
        errors.append(label + ': invalid timestamp')


post_ids = unique(data['posts'], 'posts')
for post in data['posts']:
    match = re.fullmatch(r'https://x\.com/([^/]+)/status/(\d+)', post['url'])
    require(bool(match) and match.group(2) == post['id'], 'Invalid X URL: ' + post['id'])
    require(bool(match) and match.group(1).lower() == post['handle'].lower(), 'Wrong author: ' + post['id'])
    for field in ('title', 'detail', 'role', 'metrics_checked'):
        require(bool(post.get(field)), post['id'] + ': missing ' + field)
    if post.get('views_snapshot') is not None:
        require(type(post['views_snapshot']) is int and post['views_snapshot'] >= 0, 'Invalid views: ' + post['id'])

supporters = data['thanks']['supporters']
supporter_ids = unique(supporters, 'supporters')
community = {s['post_id'] for s in supporters if s.get('post_id')}
require(community <= post_ids, 'Community references missing posts')
require(len(community) == sum(bool(s.get('post_id')) for s in supporters), 'Duplicate community post')
ranked = data['thanks']['recommended_supporter_ids']
require(set(ranked) == supporter_ids and len(ranked) == len(supporter_ids), 'Community ranking incomplete')
grouped = set()
for group in data['thanks']['groups']:
    require(set(group['supporter_ids']) <= supporter_ids, 'Unknown supporter in ' + group['id'])
    grouped.update(group['supporter_ids'])
require(grouped == supporter_ids, 'Ungrouped supporter')
activities = data['thanks']['activities']
timestamp(activities['checked_at'], 'local activities')
unique(activities['items'], 'local activities')
city_labels = activities.get('city_labels', {})
require(set(city_labels) == {a['city_id'] for a in activities['items']}, 'Activity city labels must match stable city IDs')
for city_id, label in city_labels.items():
    require(set(label) == {'zh', 'en'} and all(isinstance(value, str) and value.strip() for value in label.values()), city_id + ': bilingual city label required')
require(len({label.get('en', '').casefold() for label in city_labels.values()}) == len(city_labels), 'Duplicate English activity city labels')
require(len({label.get('zh', '') for label in city_labels.values()}) == len(city_labels), 'Duplicate Chinese activity city labels')
for activity in activities['items']:
    aid = activity['id']
    require(activity.get('status') in ('scheduled', 'planning', 'completed', 'cancelled'), aid + ': invalid activity status')
    for field in ('city_id', 'city', 'time_label', 'location', 'organizer', 'title', 'evidence_urls'):
        require(bool(activity.get(field)), aid + ': missing ' + field)
    timestamp(activity.get('checked_at'), aid)
    planning = activity.get('status') == 'planning'
    require(not planning or 'date' not in activity, aid + ': planning activity must not have a confirmed date')
    try:
        local_day = datetime.now(ZoneInfo(activity['timezone'])).date()
        activity_day = datetime.strptime(activity['expected_date'] if planning else activity['date'], '%Y-%m-%d').date()
        require(activity['status'] != 'completed' or activity_day <= local_day, aid + ': future activity marked completed')
    except (KeyError, TypeError, ValueError, ZoneInfoNotFoundError):
        errors.append(aid + ': invalid local activity date/timezone')
    require(bool(activity.get('links')), aid + ': missing public activity source link')
    for link in activity['links']:
        require(urlparse(link['url']).scheme == 'https' and bool(link['label']), aid + ': invalid activity link')
    participation = activity.get('participation', {})
    if participation:
        require(bool(participation.get('note')) and bool(participation.get('links')), aid + ': incomplete participation info')
        for link in participation.get('links', []):
            require(urlparse(link['url']).scheme in ('https', 'mailto', 'tel'), aid + ': invalid participation protocol')
            require(link.get('kind') in ('registration', 'contact', 'community'), aid + ': invalid participation kind')
            require(bool(link.get('label')) and bool(link.get('scope')) and bool(link.get('evidence_urls')), aid + ': unverified participation link')
            timestamp(link.get('verified_at'), aid + ': participation link')
            require(activity['status'] != 'completed' or link.get('kind') != 'registration', aid + ': ended event invites registration')
require('organizing_contacts' not in activities, 'Do not publish personal activity contacts or group QR codes')
directory = activities.get('coordination_sheet', {})
require(directory.get('url') == 'https://docs.google.com/spreadsheets/d/1JGoSpTpZaDBiaAP-ARHuxOw7a9WjksNo1444_Gbk1b8/edit#gid=1734390007', 'Missing source coordination sheet')
require(not list((ROOT / 'assets' / 'activities').glob('*-wechat-*.png')), 'Remove directly published WeChat QR assets')
sharing = post_ids - community
ranked = data['recommended_post_ids']
require(set(ranked) == sharing and len(ranked) == len(sharing), 'Sharing ranking missing/duplicate/community posts')
classified = set()
for category in data['post_categories']:
    ids = category['post_ids']
    require(set(ids) <= sharing and len(ids) == len(set(ids)), 'Invalid category: ' + category['id'])
    classified.update(ids)
require(classified == sharing, 'Sharing posts without a demand category')
for post in data['posts']:
    if post['id'] in sharing:
        require(post.get('sharing_intent') in ('demand', 'advocacy', 'update'), post['id'] + ': missing sharing sort intent')
        membership = {c['id'] for c in data['post_categories'] if post['id'] in c['post_ids']}
        require(set(post.get('category_ids', [])) == membership, post['id'] + ': category metadata differs from filters')
        require(post.get('category_id') in membership, post['id'] + ': primary category missing from filters')
require(data['meta']['post_count'] == len(post_ids), 'Wrong total post count')
require(data['meta']['share_post_count'] == len(sharing), 'Wrong sharing count')
require(data['meta']['community_post_count'] == len(community), 'Wrong community count')
events = [event for group in data['timeline']['groups'] for event in group['events']]
unique(events, 'timeline')
for event in events:
    try:
        datetime.strptime(event['sort_date'], '%Y-%m-%d')
    except (KeyError, ValueError, TypeError):
        errors.append('Timeline needs ISO sort_date: ' + event['id'])
progress = data['timeline']['follow_up']
timestamp(progress['checked_at'], 'case progress')
event_ids = {e['id'] for e in events}
unique(progress['next_events'] + progress['cases'] + progress['demands'], 'case progress')
for item in progress['next_events']:
    require(item.get('related_event_id') in event_ids, 'Next event missing history reference: ' + item['id'])
    try:
        datetime.strptime(item['scheduled_date'], '%Y-%m-%d')
    except (KeyError, ValueError, TypeError):
        errors.append('Next event needs scheduled date: ' + item['id'])
for event in events:
    if event['sort_date'] > data['timeline']['as_of_date']:
        require(event.get('planned_event') is True, 'Future event shown as completed: ' + event['id'])
    if event.get('follow_up_event_id'):
        require(event['follow_up_event_id'] in event_ids, 'Missing follow-up event: ' + event['id'])
articles = [article for group in data['media_coverage']['groups'] for article in group['articles']]
unique(articles, 'media')
require(len({a['url'] for a in articles}) == len(articles), 'Duplicate media article URL')
require(data['meta']['timeline_event_count'] == len(events), 'Wrong timeline count')
require(data['meta']['milestone_count'] == len(data['milestones']), 'Wrong milestone count')
petitions = data['petitions']['items']
unique(petitions, 'petitions')
require(len({p['url'] for p in petitions}) == len(petitions), 'Duplicate petition URL')
require(data['meta']['petition_count'] == len(petitions), 'Wrong petition count')
petition_categories = unique(data['petitions']['categories'], 'petition categories')
for petition in petitions:
    pid = petition['id']
    for field in ('title', 'original_title', 'organizer', 'recipient', 'summary', 'platform', 'signature_as_of'):
        require(bool(petition.get(field)), pid + ': missing ' + field)
    link = urlparse(petition['url'])
    require(link.scheme == 'https' and bool(link.netloc) and bool(link.path) and not link.fragment, pid + ': invalid petition URL')
    require(link.netloc == 'www.change.org' and link.path.startswith('/p/') and not link.query, pid + ': only canonical Change.org petitions are allowed')
    require(petition['platform'] == 'Change.org', pid + ': petition platform must be Change.org')
    require(bool(petition['category_ids']) and set(petition['category_ids']) <= petition_categories, pid + ': invalid categories')
    count = petition.get('signature_count')
    require(count is None or (type(count) is int and count >= 0), pid + ': invalid signature count')
    goal = petition.get('signature_goal')
    require(goal is None or (type(goal) is int and goal > 0), pid + ': invalid signature goal')
    if count is None:
        require(petition.get('signatures_checked_at') is None, pid + ': unknown count has an observation timestamp')
        timestamp(petition.get('source_verified_at'), pid + ': source verification')
    else:
        timestamp(petition['signatures_checked_at'], pid)
    require(petition['status'] in ('open', 'closed'), pid + ': invalid petition status')
    relevance = petition.get('relevance', {})
    require(bool(relevance.get('label')) and bool(relevance.get('detail')) and bool(relevance.get('evidence_urls')), pid + ': missing current demand relevance')
    timestamp(relevance.get('reviewed_at'), pid + ': relevance')

for url in updates['watchlist'].get('petition_urls', []):
    link = urlparse(url)
    require(link.scheme == 'https' and link.netloc == 'www.change.org' and link.path.startswith('/p/') and not link.query and not link.fragment, 'Petition watchlist must contain only canonical Change.org URLs: ' + url)
for query in updates['watchlist'].get('petition_queries', []):
    require('site:change.org' in query and '-site:change.org' not in query, 'Petition discovery queries must be limited to Change.org: ' + query)

guide = data['literacy']
contacts = {c['id']: c for c in guide['contacts']}
contact_ids = unique(guide['contacts'], 'action contacts')
action_ids = unique(guide['actions'], 'bilingual actions')
items = [i for g in guide['groups'] + guide['other_groups'] for i in g['items']]
unique(items, 'responsibility cards')
referenced = set()
for item in items + guide['district_guide']['items']:
    ids = item.get('action_ids', []) + item.get('special_action_ids', [])
    require(bool(ids) and set(ids) <= action_ids, 'Missing action template: ' + item['id'])
    referenced.update(ids)
require(referenced == action_ids, 'Unused action templates')
used_contacts = set()
for action in guide['actions']:
    aid = action['id']
    require(bool(action['contact_ids']) and set(action['contact_ids']) <= contact_ids, 'Missing action contact: ' + aid)
    used_contacts.update(action['contact_ids'])
    for lang in ('zh', 'en'):
        template = action.get('templates', {}).get(lang, {})
        require(bool(template.get('body')) and bool(template.get('subject')), 'Missing bilingual text: ' + aid)
        for cid in action['contact_ids']:
            c = contacts[cid]
            if c.get('max_characters'):
                require(len(template.get('body', '')) <= c['max_characters'], 'Template exceeds form limit: ' + aid + '/' + lang)
            if c.get('max_words') and lang == 'en':
                require(len(template.get('body', '').split()) <= c['max_words'], 'Template exceeds word limit: ' + aid)
require(used_contacts == contact_ids, 'Unused action contacts')
for contact in guide['contacts']:
    cid = contact['id']
    link = urlparse(contact['url'])
    require(link.scheme in ('https', 'mailto', 'tel'), 'Invalid contact protocol: ' + cid)
    require(bool(contact.get('scope')) and bool(contact.get('label')), 'Missing contact purpose: ' + cid)
    require(bool(contact.get('evidence_urls')), 'Missing verified contact evidence: ' + cid)
    timestamp(contact['verified_at'], cid)

pages = {item['id'] for item in data['navigation']}
require(pages == {'share', 'thanks', 'petitions', 'timeline', 'literacy', 'dignity', 'media'}, 'Wrong tab set')
require(data['navigation'][-1]['id'] == 'media', 'Media must be last tab')
require(data['meta']['layout']['page_count'] == len(pages), 'Wrong page count')
versions = set()
for page in data['navigation']:
    text = (ROOT / page['href']).read_text()
    require('href="monitor.html"' not in text, 'Retired tab linked from ' + page['href'])
    versions.update(re.findall(r'(?:app\.js|styles\.css)\?v=([^"\s]+)', text))
require(len(versions) == 1, 'Page release tokens disagree')
require(set(updates['tab_checks']) == pages, 'Missing tab check record')
for tab, check in updates['tab_checks'].items():
    require(check['status'] in ('checked', 'partial', 'unavailable'), 'Invalid check status: ' + tab)
    timestamp(check['checked_at'], tab)
    require(bool(check['note']), 'Missing coverage note: ' + tab)
    require(bool(check['checked_urls']), 'Missing evidence scope: ' + tab)
require(len(updates['runs']) <= 20, 'Too many run logs')
for run in updates['runs']:
    require(set(run['tabs']) == set(run.get('scope_tabs', pages)), 'Run lacks a tab from its recorded scope')
    timestamp(run['completed_at'], 'run')

cases = data['dignity']['cases']
unique(cases, 'dignity cases')
for case in cases:
    cid = case['id']
    require(all(case.get(key) for key in ('card_title', 'card_summary', 'tags')), 'Dignity post card lacks summary or tags: ' + cid)
    portrait = case.get('portrait', {})
    require(bool(portrait.get('src')) and (ROOT / portrait.get('src', '')).is_file(), 'Dignity portrait file missing: ' + cid)
    require(portrait.get('source_url', '').startswith('https://') and bool(portrait.get('credit')) and bool(portrait.get('caption')), 'Dignity portrait lacks source, credit or context: ' + cid)
    timestamp(portrait.get('checked_at'), cid + '/portrait')
    match = re.fullmatch(r'https://x\.com/([^/]+)/status/(\d+)', case['url'])
    instagram_original = (
        cid == 'jasmin-wells-20261207'
        and case.get('platform') == 'instagram'
        and case.get('author_handle') == 'unmaskedpoet'
        and case['url'] == 'https://www.instagram.com/unmaskedpoet/reel/Dgp5keGx26c/'
    )
    require(instagram_original or bool(match) and match.group(1).lower() == case['author_handle'].lower(), 'Dignity case author/URL mismatch: ' + cid)
    require(instagram_original or bool(match) and match.group(2) not in post_ids, 'Criticized post entered support feed: ' + cid)
    require(case['url'] not in {post['url'] for post in data['posts']}, 'Criticized post entered support feed: ' + cid)
    if instagram_original:
        require(case.get('published_precision') == 'date', 'Instagram original requires verified date-only publication: ' + cid)
        require(not case.get('published_at'), 'Date-only publication must not invent a timestamp: ' + cid)
        published_date = case.get('published_date', '')
        require(published_date == '2026-12-07' and bool(case.get('published_label')), 'Instagram original lacks its verified publication date: ' + cid)
    else:
        require(case.get('published_precision') in (None, 'timestamp'), 'X case requires timestamp publication precision: ' + cid)
        timestamp(case.get('published_at'), cid + '/published')
    timestamp(case.get('checked_at'), cid + '/checked')
    evidence = set(case.get('evidence_urls', []))
    require(case['url'] in evidence and len(case.get('identity_evidence_urls', [])) >= 1, 'Case lacks original or identity evidence: ' + cid)
    require(all(url.startswith('https://') for url in evidence), 'Invalid case source protocol: ' + cid)
    require(isinstance(case.get('rebuttals'), list), 'Case rebuttals must be a list: ' + cid)
    require(bool(case.get('quote_zh')), 'Case lacks original translation: ' + cid)
    if case.get('case_relation') == 'broader_anti_asian_discrimination':
        require(bool(case.get('context_note')), 'Broader case lacks relationship context: ' + cid)
    unique(case['rebuttals'], cid + '/rebuttals')
    for rebuttal in case['rebuttals']:
        rid = rebuttal['id']
        response_match = re.fullmatch(r'https://x\.com/([^/]+)/status/(\d+)', rebuttal['url'])
        require(bool(response_match) and response_match.group(1).lower() == rebuttal['author_handle'].lower(), 'Rebuttal author/URL mismatch: ' + rid)
        direct_response = bool(match) and match.group(2) in (rebuttal.get('quoted_status'), rebuttal.get('replying_to_status'))
        explicit_case_response = (
            rebuttal.get('relationship_type') == 'explicit_case_response'
            and rebuttal.get('related_case_id') == cid
            and rebuttal.get('selection_basis') in {
                'verified_public_official_explicitly_addresses_case',
                'verified_public_figure_explicitly_addresses_case',
            }
            and bool(rebuttal.get('identity_evidence_urls'))
            and bool(rebuttal.get('verification', {}).get('relationship_method'))
            and bool(rebuttal.get('verification', {}).get('text_sha256'))
        )
        require(direct_response or explicit_case_response, 'Rebuttal lacks a verified relationship to the case: ' + rid)
        selected_reply = rebuttal.get('selection_basis') == 'user_requested_phrase_match'
        require(rebuttal['url'] in evidence and (bool(rebuttal.get('identity_evidence_urls')) or selected_reply), 'Rebuttal lacks original/identity evidence: ' + rid)
        require(all(url in evidence for url in rebuttal.get('identity_evidence_urls', [])), 'Unregistered rebuttal identity source: ' + rid)
        if selected_reply:
            require(bool(rebuttal.get('requested_phrase')) and rebuttal.get('role') == 'X 用户', 'Selected reply must not imply an unverified public identity: ' + rid)
        require(bool(rebuttal.get('excerpt_zh')) and bool(rebuttal.get('excerpt_original')), 'Rebuttal lacks attributed excerpt: ' + rid)
        require(len(rebuttal['excerpt_original'].split()) <= 25, 'Rebuttal excerpt too long: ' + rid)
        timestamp(rebuttal.get('published_at'), rid + '/published')
        metrics = rebuttal['metrics_snapshot']
        require(metrics['views'] is None or isinstance(metrics['views'], int) and metrics['views'] >= 0, 'Invalid rebuttal views: ' + rid)
        timestamp(metrics.get('checked_at'), rid + '/metrics')
    followup = case.get('followup')
    if followup:
        follow_match = re.fullmatch(r'https://x\.com/([^/]+)/status/(\d+)', followup['url'])
        require(bool(follow_match) and follow_match.group(1).lower() == case['author_handle'].lower(), 'Case follow-up author mismatch: ' + cid)
        require(bool(match) and followup.get('replying_to_status') == match.group(2), 'Case follow-up thread mismatch: ' + cid)
        require(bool(follow_match) and follow_match.group(2) not in post_ids, 'Criticized follow-up entered support feed: ' + cid)
        require(followup['url'] in evidence, 'Case follow-up lacks evidence: ' + cid)
        timestamp(followup.get('published_at'), cid + '/followup')
    unique(case.get('author_followups', []), cid + '/author_followups')
    for followup in case.get('author_followups', []):
        fid = followup['id']
        follow_match = re.fullmatch(r'https://x\.com/([^/]+)/status/(\d+)', followup['url'])
        require(bool(follow_match) and follow_match.group(1).lower() == case['author_handle'].lower() and follow_match.group(2) == fid, 'Author follow-up identity mismatch: ' + fid)
        require(fid not in post_ids and followup['url'] in evidence, 'Author follow-up lacks evidence or entered support feed: ' + fid)
        require(bool(followup.get('summary')), 'Author follow-up lacks summary: ' + fid)
        timestamp(followup.get('published_at'), fid + '/published')
        timestamp(followup.get('checked_at'), fid + '/checked')
        metrics = followup['metrics_snapshot']
        require(metrics['views'] is None or isinstance(metrics['views'], int) and metrics['views'] >= 0, 'Invalid follow-up views: ' + fid)
        timestamp(metrics.get('checked_at'), fid + '/metrics')

toolkit = json.loads((ROOT / 'toolkit-data.json').read_text())
printable_signs = toolkit['nyc_slogans'] + [p for group in toolkit['slogan_groups'] for p in group['pairs']]
photo_ids = {str(p['id']) for p in toolkit['photos']}
for group in toolkit.get('city_slogan_appendices', []):
    require(bool(group.get('city')) and bool(group.get('event_date')), 'City sign appendix lacks event context')
    require(bool(group.get('slogans')), 'Empty city sign appendix')
    for sign in group.get('slogans', []):
        require(str(sign.get('photo_id')) in photo_ids and bool(sign.get('source_url')), 'City sign lacks photo evidence or source')
        require(bool(sign.get('text')) and bool(sign.get('translation')), 'City sign lacks original or translation')
        if sign.get('print_url'):
            printable_signs.append(sign)
for sign in printable_signs:
    url = sign.get('print_url', '')
    require(bool(re.fullmatch(r'assets/toolkit/signs/[a-z0-9-]+\.pdf', url)), 'Missing or invalid English sign PDF')
    path = ROOT / url
    require(path.is_file() and path.read_bytes().startswith(b'%PDF-'), 'Missing print file: ' + url)

report_urls = set()
report_ids = set()
for report in toolkit.get('rally_reports', []):
    require(report.get('url', '').startswith('https://'), 'Rally report lacks HTTPS source')
    require(report.get('url') not in report_urls, 'Duplicate rally report URL')
    require(report.get('id') and report['id'] not in report_ids, 'Missing or duplicate rally report ID')
    require(all(report.get(k) for k in ('city', 'publisher', 'title_zh', 'format', 'source_records')), 'Rally report lacks provenance or reader context')
    require(report.get('date_kind') in ('published', 'event'), 'Rally report date kind unclear')
    require(bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}', report.get('date', ''))), 'Rally report date invalid')
    report_urls.add(report.get('url'))
    report_ids.add(report.get('id'))

if errors:
    raise SystemExit('\n'.join(errors))
print('Site data valid: %d sharing posts, %d community posts, %d timeline events, %d petitions, %d tab checks.' %
      (len(sharing), len(community), len(events), len(petitions), len(pages)))
