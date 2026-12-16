use std::collections::{HashMap, VecDeque};
use std::hash::Hash;

/// Bounded LRU cache enforcing both entry count and byte budgets so desktop RAM
/// remains strictly below 100 MB even on illustrated EPUBs.
pub struct BoundedLruCache<K, V> {
    map: HashMap<K, (V, usize)>,
    order: VecDeque<K>,
    max_entries: usize,
    max_bytes: usize,
    total_bytes: usize,
    size_of: fn(&V) -> usize,
}

impl<K: Eq + Hash + Clone, V> BoundedLruCache<K, V> {
    pub fn new(max_entries: usize, max_bytes: usize, size_of: fn(&V) -> usize) -> Self {
        Self {
            map: HashMap::new(),
            order: VecDeque::new(),
            max_entries,
            max_bytes,
            total_bytes: 0,
            size_of,
        }
    }

    pub fn len(&self) -> usize {
        self.map.len()
    }

    pub fn bytes(&self) -> usize {
        self.total_bytes
    }

    pub fn get(&mut self, key: &K) -> Option<&V> {
        if !self.map.contains_key(key) {
            return None;
        }
        self.touch(key);
        self.map.get(key).map(|(v, _)| v)
    }

    pub fn insert(&mut self, key: K, value: V) {
        if self.max_entries == 0 {
            return;
        }
        let bytes = (self.size_of)(&value);
        if bytes > self.max_bytes {
            return;
        }
        if let Some((_, prev_bytes)) = self.map.remove(&key) {
            self.total_bytes = self.total_bytes.saturating_sub(prev_bytes);
            self.order.retain(|k| k != &key);
        }
        self.order.push_back(key.clone());
        self.map.insert(key, (value, bytes));
        self.total_bytes += bytes;
        self.evict_if_needed();
    }

    pub fn clear(&mut self) {
        self.map.clear();
        self.order.clear();
        self.total_bytes = 0;
    }

    fn touch(&mut self, key: &K) {
        self.order.retain(|k| k != key);
        self.order.push_back(key.clone());
    }

    fn evict_if_needed(&mut self) {
        while self.map.len() > self.max_entries || self.total_bytes > self.max_bytes {
            let Some(oldest) = self.order.pop_front() else {
                break;
            };
            if let Some((_, bytes)) = self.map.remove(&oldest) {
                self.total_bytes = self.total_bytes.saturating_sub(bytes);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::BoundedLruCache;

    #[test]
    fn evicts_oldest_by_count_and_bytes() {
        let mut cache = BoundedLruCache::new(3, 10, |v: &String| v.len());
        cache.insert("a", "1234".into());
        cache.insert("b", "5678".into());
        assert_eq!(cache.get(&"a").map(String::as_str), Some("1234"));
        cache.insert("c", "9012".into());
        assert_eq!(cache.get(&"b"), None);
        assert!(cache.bytes() <= 10);
        cache.clear();
        assert_eq!(cache.len(), 0);
        assert_eq!(cache.bytes(), 0);
    }
}
