import time
import urllib.request
import xml.etree.ElementTree as ET
import re
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache to speed up loading and prevent hitting Google's servers on every request
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_TTL = 300  # 5 minutes in seconds

def parse_content(content):
    if not content:
        return []
    # Split content using <h3> tags as separators
    parts = re.split(r'(<h3>.*?</h3>)', content)
    items = []
    
    # If there's text before the first <h3>, capture it as General info
    if parts[0].strip():
        items.append({
            'type': 'General',
            'body': parts[0].strip()
        })
        
    for i in range(1, len(parts), 2):
        if i + 1 < len(parts):
            header = parts[i]
            body = parts[i+1].strip()
            
            # Extract release type (e.g. Feature, Issue, Announcement) from <h3>
            match = re.search(r'<h3>(.*?)</h3>', header)
            item_type = match.group(1) if match else "General"
            
            items.append({
                'type': item_type.strip(),
                'body': body
            })
    return items

def fetch_and_parse_feed():
    now = time.time()
    if cache["data"] is not None and (now - cache["last_fetched"]) < CACHE_TTL:
        return cache["data"]
        
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AntigravityClient/1.0'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        entries = root.findall('atom:entry', ns)
        
        parsed_entries = []
        for entry in entries:
            title_el = entry.find('atom:title', ns)
            id_el = entry.find('atom:id', ns)
            updated_el = entry.find('atom:updated', ns)
            content_el = entry.find('atom:content', ns)
            
            # Extract link
            link_el = entry.find('atom:link', ns)
            link = ""
            if link_el is not None:
                link = link_el.attrib.get('href', '')
                
            entry_title = title_el.text if title_el is not None else "No Date"
            entry_updated = updated_el.text if updated_el is not None else ""
            entry_id = id_el.text if id_el is not None else ""
            entry_content = content_el.text if content_el is not None else ""
            
            # Parse the individual release notes inside this entry
            sub_items = parse_content(entry_content)
            
            parsed_entries.append({
                'date_str': entry_title,
                'updated': entry_updated,
                'id': entry_id,
                'link': link,
                'items': sub_items
            })
            
        cache["data"] = parsed_entries
        cache["last_fetched"] = now
        return parsed_entries
    except Exception as e:
        print(f"Error fetching feed: {e}")
        # Fallback to stale cache if we have it, otherwise propagate error
        if cache["data"] is not None:
            return cache["data"]
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    try:
        data = fetch_and_parse_feed()
        return jsonify({
            'status': 'success',
            'data': data
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    # Flask application runs on port 5000
    app.run(debug=True, host='127.0.0.1', port=5000)
