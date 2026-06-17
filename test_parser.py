import re

def parse_content(content):
    if not content:
        return []
    parts = re.split(r'(<h3>.*?</h3>)', content)
    items = []
    
    # If there's text before the first <h3>, capture it
    if parts[0].strip():
        items.append({
            'type': 'General',
            'body': parts[0].strip()
        })
        
    for i in range(1, len(parts), 2):
        if i + 1 < len(parts):
            header = parts[i]
            body = parts[i+1].strip()
            
            # Extract type
            match = re.search(r'<h3>(.*?)</h3>', header)
            item_type = match.group(1) if match else "General"
            
            items.append({
                'type': item_type.strip(),
                'body': body
            })
    return items

content1 = """
<h3>Announcement</h3>
<p>Table Explorer behavior is moving to the <strong>Reference</strong> panel. This transition
will occur in July 2026 or later. For more information, see
<a href="https://docs.cloud.google.com/bigquery/docs/table-explorer">Table Explorer</a>.</p>
"""

content2 = """
<h3>Feature</h3>
<p>Use Gemini Cloud Assist...</p>
<h3>Issue</h3>
<p>Support for configuring daily...</p>
<h3>Feature</h3>
<p>You can resize...</p>
"""

print("Content 1 items:")
for it in parse_content(content1):
    print("- Type:", it['type'])
    print("  Body:", it['body'])

print("\nContent 2 items:")
for it in parse_content(content2):
    print("- Type:", it['type'])
    print("  Body:", it['body'])
