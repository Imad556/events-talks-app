// BIGQUERY RELEASE EXPLORER - JAVASCRIPT LOGIC

document.addEventListener('DOMContentLoaded', () => {
    // STATE MANAGEMENT
    let releaseEntries = []; // Holds the raw entries from the API
    let flatReleaseItems = []; // Holds normalized, individual release items
    let bookmarks = loadBookmarks(); // Holds list of bookmarked item unique IDs
    
    let activeTab = 'feed'; // 'feed' or 'bookmarks'
    let activeFilter = 'all'; // 'all', 'feature', 'announcement', 'issue', 'deprecation'
    let searchQuery = '';
    let sortOrder = 'desc'; // 'desc' (newest first) or 'asc' (oldest first)

    // DOM ELEMENTS
    const refreshBtn = document.getElementById('refresh-btn');
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const feedTab = document.getElementById('feed-tab');
    const bookmarkTab = document.getElementById('bookmark-tab');
    const bookmarkCountLabel = document.getElementById('bookmark-count');
    
    const filterBtns = document.querySelectorAll('.filter-btn');
    const badgeAll = document.getElementById('badge-all');
    const badgeFeatures = document.getElementById('badge-features');
    const badgeAnnouncements = document.getElementById('badge-announcements');
    const badgeIssues = document.getElementById('badge-issues');
    const badgeDeprecations = document.getElementById('badge-deprecations');
    
    const countTotal = document.getElementById('count-total');
    const countFeatures = document.getElementById('count-features');
    const countAnnouncements = document.getElementById('count-announcements');
    const countIssues = document.getElementById('count-issues');
    
    const sortSelect = document.getElementById('sort-select');
    const loadingSkeletons = document.getElementById('loading-skeletons');
    const emptyState = document.getElementById('empty-state');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');
    const releasesFeed = document.getElementById('releases-feed');
    const resultsCountLabel = document.getElementById('results-count-label');
    
    // Modal Elements
    const detailModal = document.getElementById('detail-modal');
    const modalClose = document.getElementById('modal-close');
    const modalBadge = document.getElementById('modal-badge');
    const modalDate = document.getElementById('modal-date');
    const modalTitle = document.getElementById('modal-title');
    const modalHtmlContent = document.getElementById('modal-html-content');
    const modalBookmarkBtn = document.getElementById('modal-bookmark-btn');
    const modalBookmarkText = document.getElementById('modal-bookmark-text');
    const modalShareBtn = document.getElementById('modal-share-btn');
    const modalTweetBtn = document.getElementById('modal-tweet-btn');
    
    // Toast Notification
    const toast = document.getElementById('toast-notification');
    const toastMsg = document.getElementById('toast-message');

    // INITIALIZATION
    initTheme();
    fetchReleases();
    updateBookmarkLabels();

    // EVENT LISTENERS
    refreshBtn.addEventListener('click', fetchReleases);
    themeToggleBtn.addEventListener('click', toggleTheme);
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        renderFeed();
    });
    
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        renderFeed();
    });
    
    feedTab.addEventListener('click', () => {
        activeTab = 'feed';
        feedTab.classList.add('active');
        feedTab.setAttribute('aria-selected', 'true');
        bookmarkTab.classList.remove('active');
        bookmarkTab.setAttribute('aria-selected', 'false');
        renderFeed();
    });
    
    bookmarkTab.addEventListener('click', () => {
        activeTab = 'bookmarks';
        bookmarkTab.classList.add('active');
        bookmarkTab.setAttribute('aria-selected', 'true');
        feedTab.classList.remove('active');
        feedTab.setAttribute('aria-selected', 'false');
        renderFeed();
    });
    
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.getAttribute('data-type');
            renderFeed();
        });
    });
    
    sortSelect.addEventListener('change', (e) => {
        sortOrder = e.target.value;
        renderFeed();
    });
    
    resetFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        activeFilter = 'all';
        filterBtns.forEach(btn => {
            if (btn.getAttribute('data-type') === 'all') btn.classList.add('active');
            else btn.classList.remove('active');
        });
        renderFeed();
    });
    
    // Close Modal Events
    modalClose.addEventListener('click', closeModal);
    detailModal.addEventListener('click', (e) => {
        if (e.target === detailModal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && detailModal.classList.contains('open')) {
            closeModal();
        }
    });

    // Export Buttons
    document.getElementById('export-json-btn').addEventListener('click', exportJSON);
    document.getElementById('export-csv-btn').addEventListener('click', exportCSV);

    // THEME HANDLING
    function initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        if (savedTheme === 'light') {
            document.body.classList.remove('dark-theme');
            document.body.classList.add('light-theme');
        } else {
            document.body.classList.remove('light-theme');
            document.body.classList.add('dark-theme');
        }
    }

    function toggleTheme() {
        if (document.body.classList.contains('dark-theme')) {
            document.body.classList.remove('dark-theme');
            document.body.classList.add('light-theme');
            localStorage.setItem('theme', 'light');
        } else {
            document.body.classList.remove('light-theme');
            document.body.classList.add('dark-theme');
            localStorage.setItem('theme', 'dark');
        }
        showToast(`Switched to ${document.body.classList.contains('dark-theme') ? 'Dark' : 'Light'} Mode`);
    }

    // FETCH DATA FROM FLASK BACKEND API
    async function fetchReleases() {
        showLoading(true);
        const refreshIcon = refreshBtn.querySelector('i');
        if (refreshIcon) refreshIcon.classList.add('fa-spin');
        try {
            const response = await fetch('/api/releases');
            if (!response.ok) throw new Error('Failed to fetch release notes from API');
            
            const result = await response.json();
            if (result.status === 'success') {
                releaseEntries = result.data;
                processReleaseItems();
                updateStats();
                renderFeed();
            } else {
                throw new Error(result.message || 'Unknown error');
            }
        } catch (error) {
            console.error('Error:', error);
            resultsCountLabel.textContent = 'Error loading release notes.';
            showToast('Error syncing feed. Please try again.');
        } finally {
            showLoading(false);
            if (refreshIcon) refreshIcon.classList.remove('fa-spin');
        }
    }

    // PROCESS AND FLATTEN ATOM FEED ENTRIES
    function processReleaseItems() {
        flatReleaseItems = [];
        
        releaseEntries.forEach(entry => {
            const dateStr = entry.date_str;
            const updated = entry.updated;
            const link = entry.link;
            const entryId = entry.id;
            
            entry.items.forEach((item, index) => {
                const normalizedType = normalizeType(item.type);
                const uniqueId = `${entryId.replace(/[^a-zA-Z0-9]/g, '_')}_${index}`;
                
                flatReleaseItems.push({
                    id: uniqueId,
                    originalEntryId: entryId,
                    dateStr: dateStr,
                    updated: updated,
                    link: link,
                    type: item.type, // original string
                    normalizedType: normalizedType,
                    body: item.body
                });
            });
        });
    }

    // NORMALIZE HEADINGS TO STANDARD KEYWORDS
    function normalizeType(typeStr) {
        const t = typeStr.toLowerCase();
        if (t.includes('feature')) return 'feature';
        if (t.includes('announcement')) return 'announcement';
        if (t.includes('issue') || t.includes('fix') || t.includes('bug')) return 'issue';
        if (t.includes('deprecat')) return 'deprecation';
        return 'general';
    }

    // SHOW/HIDE LOADING SKELETONS
    function showLoading(isLoading) {
        if (isLoading) {
            loadingSkeletons.style.display = 'flex';
            releasesFeed.style.display = 'none';
            emptyState.style.display = 'none';
            resultsCountLabel.textContent = 'Loading latest release notes...';
        } else {
            loadingSkeletons.style.display = 'none';
        }
    }

    // UPDATE STATS AND BADGE NUMBERS
    function updateStats() {
        // Flat item counts
        const total = flatReleaseItems.length;
        const features = flatReleaseItems.filter(item => item.normalizedType === 'feature').length;
        const announcements = flatReleaseItems.filter(item => item.normalizedType === 'announcement').length;
        const issues = flatReleaseItems.filter(item => item.normalizedType === 'issue').length;
        const deprecations = flatReleaseItems.filter(item => item.normalizedType === 'deprecation').length;

        // Update dashboard counters
        countTotal.textContent = total;
        countFeatures.textContent = features;
        countAnnouncements.textContent = announcements;
        countIssues.textContent = issues;

        // Update sidebar badges
        badgeAll.textContent = total;
        badgeFeatures.textContent = features;
        badgeAnnouncements.textContent = announcements;
        badgeIssues.textContent = issues;
        badgeDeprecations.textContent = deprecations;
    }

    // FILTER, SORT AND RENDER THE FEED ITEMS
    function renderFeed() {
        // 1. Filter items
        let filteredItems = flatReleaseItems.filter(item => {
            // Tab filter (Release Feed vs Saved Bookmarks)
            if (activeTab === 'bookmarks' && !bookmarks.includes(item.id)) {
                return false;
            }
            
            // Type filter badge
            if (activeFilter !== 'all' && item.normalizedType !== activeFilter) {
                return false;
            }
            
            // Search query filter
            if (searchQuery) {
                const bodyText = stripHtml(item.body).toLowerCase();
                const typeText = item.type.toLowerCase();
                const dateText = item.dateStr.toLowerCase();
                return bodyText.includes(searchQuery) || typeText.includes(searchQuery) || dateText.includes(searchQuery);
            }
            
            return true;
        });

        // Update status label
        const tabName = activeTab === 'bookmarks' ? 'saved' : 'latest';
        resultsCountLabel.textContent = `Showing ${filteredItems.length} ${tabName} release item(s)`;

        // 2. Empty state check
        if (filteredItems.length === 0) {
            releasesFeed.style.display = 'none';
            emptyState.style.display = 'block';
            return;
        }
        
        emptyState.style.display = 'none';
        releasesFeed.style.display = 'flex';

        // 3. Sort items by Date
        filteredItems.sort((a, b) => {
            const dateA = new Date(a.updated || a.dateStr);
            const dateB = new Date(b.updated || b.dateStr);
            return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
        });

        // 4. Group items by Date for Timeline rendering
        const groupedByDate = {};
        filteredItems.forEach(item => {
            if (!groupedByDate[item.dateStr]) {
                groupedByDate[item.dateStr] = [];
            }
            groupedByDate[item.dateStr].push(item);
        });

        // 5. Generate and render HTML
        releasesFeed.innerHTML = '';
        
        // Loop through date groups
        const orderedDates = Object.keys(groupedByDate).sort((a, b) => {
            // Get date representing the group from first item
            const dateA = new Date(groupedByDate[a][0].updated || a);
            const dateB = new Date(groupedByDate[b][0].updated || b);
            return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
        });

        orderedDates.forEach(dateStr => {
            const items = groupedByDate[dateStr];
            
            // Create Date Grouping wrapper
            const dateGroupDiv = document.createElement('div');
            dateGroupDiv.className = 'feed-date-group';
            
            // Create Date Header
            const dateHeaderDiv = document.createElement('div');
            dateHeaderDiv.className = 'feed-date-header';
            dateHeaderDiv.innerHTML = `
                <div class="date-indicator-dot"></div>
                <h3 class="date-title">${dateStr}</h3>
            `;
            dateGroupDiv.appendChild(dateHeaderDiv);
            
            // Create Cards for items on this date
            items.forEach(item => {
                const cardDiv = document.createElement('article');
                cardDiv.className = `release-card border-${item.normalizedType}`;
                cardDiv.id = `card-${item.id}`;
                
                const isBookmarked = bookmarks.includes(item.id);
                const bookmarkClass = isBookmarked ? 'fa-solid' : 'fa-regular';
                
                cardDiv.innerHTML = `
                    <div class="card-header">
                        <div class="badge-and-meta">
                            <span class="type-badge type-${item.normalizedType}">${item.type}</span>
                        </div>
                        <div class="card-actions">
                            <button class="btn btn-icon btn-sm bookmark-btn" data-id="${item.id}" title="${isBookmarked ? 'Remove Bookmark' : 'Bookmark Release'}" aria-label="Bookmark">
                                <i class="${bookmarkClass} fa-bookmark"></i>
                            </button>
                            <button class="btn btn-icon btn-sm tweet-card-btn" data-id="${item.id}" title="Tweet about this update" aria-label="Tweet">
                                <i class="fa-brands fa-x-twitter"></i>
                            </button>
                            <button class="btn btn-icon btn-sm share-btn" data-link="${item.link}" title="Copy Link" aria-label="Copy Link">
                                <i class="fa-solid fa-link"></i>
                            </button>
                        </div>
                    </div>
                    <div class="card-body">
                        ${item.body}
                    </div>
                `;
                
                // Add click event for full detail modal (excluding button clicks)
                cardDiv.addEventListener('click', (e) => {
                    if (!e.target.closest('button') && !e.target.closest('a')) {
                        openModal(item);
                    }
                });
                
                dateGroupDiv.appendChild(cardDiv);
            });
            
            releasesFeed.appendChild(dateGroupDiv);
        });

        // Attach action handlers for dynamically rendered elements
        attachCardButtonHandlers();
    }

    // CARD BUTTON HANDLERS (BOOKMARK / COPY LINK)
    function attachCardButtonHandlers() {
        // Bookmark Buttons
        releasesFeed.querySelectorAll('.bookmark-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = btn.getAttribute('data-id');
                toggleBookmark(id);
                
                // Update UI state immediately without complete rebuild for smooth transitions
                const isBookmarked = bookmarks.includes(id);
                const icon = btn.querySelector('i');
                icon.className = `${isBookmarked ? 'fa-solid' : 'fa-regular'} fa-bookmark`;
                btn.title = isBookmarked ? 'Remove Bookmark' : 'Bookmark Release';
                
                if (activeTab === 'bookmarks') {
                    // Re-render feed to drop the unbookmarked item
                    renderFeed();
                }
            });
        });

        // Tweet Buttons on Cards
        releasesFeed.querySelectorAll('.tweet-card-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = btn.getAttribute('data-id');
                const item = flatReleaseItems.find(x => x.id === id);
                if (item) tweetRelease(item);
            });
        });

        // Copy Share Link Buttons
        releasesFeed.querySelectorAll('.share-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const link = btn.getAttribute('data-link');
                copyToClipboard(link);
            });
        });
    }

    // DETAIL MODAL FUNCTIONS
    function openModal(item) {
        modalBadge.className = `type-badge type-${item.normalizedType}`;
        modalBadge.textContent = item.type;
        modalDate.textContent = item.dateStr;
        modalTitle.textContent = `${item.type} Update`;
        modalHtmlContent.innerHTML = item.body;
        
        // Update bookmark button text in modal
        const isBookmarked = bookmarks.includes(item.id);
        modalBookmarkText.textContent = isBookmarked ? 'Remove Saved' : 'Save Release';
        const bookmarkIcon = modalBookmarkBtn.querySelector('i');
        bookmarkIcon.className = `${isBookmarked ? 'fa-solid' : 'fa-regular'} fa-bookmark`;
        
        // Attach click handlers to modal actions
        modalBookmarkBtn.onclick = () => {
            toggleBookmark(item.id);
            const isBookmarkedNow = bookmarks.includes(item.id);
            modalBookmarkText.textContent = isBookmarkedNow ? 'Remove Saved' : 'Save Release';
            bookmarkIcon.className = `${isBookmarkedNow ? 'fa-solid' : 'fa-regular'} fa-bookmark`;
            
            // Re-render feed card state under modal
            renderFeed();
        };
        
        modalTweetBtn.onclick = () => {
            tweetRelease(item);
        };
        
        modalShareBtn.onclick = () => {
            copyToClipboard(item.link);
        };
        
        detailModal.classList.add('open');
        detailModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden'; // Stop scrolling behind modal
    }

    function closeModal() {
        detailModal.classList.remove('open');
        detailModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = ''; // Resume scrolling
    }

    // BOOKMARK LOCAL STORAGE LOGIC
    function loadBookmarks() {
        try {
            return JSON.parse(localStorage.getItem('bq_bookmarks')) || [];
        } catch (e) {
            return [];
        }
    }

    function toggleBookmark(itemId) {
        const index = bookmarks.indexOf(itemId);
        if (index > -1) {
            bookmarks.splice(index, 1);
            showToast('Release note removed from bookmarks.');
        } else {
            bookmarks.push(itemId);
            showToast('Release note bookmarked successfully!');
        }
        localStorage.setItem('bq_bookmarks', JSON.stringify(bookmarks));
        updateBookmarkLabels();
    }

    function updateBookmarkLabels() {
        bookmarkCountLabel.textContent = bookmarks.length;
    }

    // CLIPBOARD ACTIONS & TOAST
    function copyToClipboard(text) {
        if (!text) {
            showToast('No URL available for this release.');
            return;
        }
        navigator.clipboard.writeText(text).then(() => {
            showToast('Copied release link to clipboard!');
        }).catch(err => {
            console.error('Could not copy text: ', err);
            // Fallback for non-secure contexts
            const textArea = document.createElement('textarea');
            textArea.value = text;
            document.body.appendChild(textArea);
            textArea.select();
            try {
                document.execCommand('copy');
                showToast('Copied release link to clipboard!');
            } catch (err) {
                showToast('Failed to copy link.');
            }
            document.body.removeChild(textArea);
        });
    }

    function showToast(message) {
        toastMsg.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    // EXPORT DATA FUNCTIONS
    function getFilteredListForExport() {
        return flatReleaseItems.filter(item => {
            if (activeTab === 'bookmarks' && !bookmarks.includes(item.id)) return false;
            if (activeFilter !== 'all' && item.normalizedType !== activeFilter) return false;
            if (searchQuery) {
                const bodyText = stripHtml(item.body).toLowerCase();
                const typeText = item.type.toLowerCase();
                const dateText = item.dateStr.toLowerCase();
                return bodyText.includes(searchQuery) || typeText.includes(searchQuery) || dateText.includes(searchQuery);
            }
            return true;
        });
    }

    function exportJSON() {
        const list = getFilteredListForExport();
        if (list.length === 0) {
            showToast('No data to export.');
            return;
        }
        const dataStr = JSON.stringify(list, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bigquery_release_notes_${activeFilter}_${activeTab}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('JSON export downloaded.');
    }

    function exportCSV() {
        const list = getFilteredListForExport();
        if (list.length === 0) {
            showToast('No data to export.');
            return;
        }
        
        let csvContent = "data:text/csv;charset=utf-8,";
        // Header
        csvContent += '"Date","Type","Link","Description"\r\n';
        
        list.forEach(item => {
            const cleanBody = stripHtml(item.body).replace(/"/g, '""');
            csvContent += `"${item.dateStr}","${item.type}","${item.link}","${cleanBody}"\r\n`;
        });
        
        const encodedUri = encodeURI(csvContent);
        const a = document.createElement('a');
        a.href = encodedUri;
        a.download = `bigquery_release_notes_${activeFilter}_${activeTab}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast('CSV export downloaded.');
    }

    // UTILITIES
    function stripHtml(html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return doc.body.textContent || "";
    }

    function tweetRelease(item) {
        const cleanBody = stripHtml(item.body).replace(/\s+/g, ' ').trim();
        // Truncate snippet to keep tweet under 280 character limit
        const maxSnippetLen = 120;
        const snippet = cleanBody.length > maxSnippetLen 
            ? cleanBody.substring(0, maxSnippetLen) + '...' 
            : cleanBody;
            
        const tweetText = `BigQuery Update [${item.dateStr}]: ${item.type} - "${snippet}"\n\nRead details: ${item.link}\n#GCP #BigQuery #DataEngineering`;
        const tweetUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        window.open(tweetUrl, '_blank', 'width=600,height=450,location=0,status=0');
    }
});
