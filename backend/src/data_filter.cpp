#include "data_filter.h"
#include <algorithm>
#include <cstring>

static constexpr double OXYGEN_SLOPE_ALARM_THRESHOLD = -0.45;

DataFilter::DataFilter(size_t window_size, double max_bubble_threshold)
    : window_size_(window_size), bubble_threshold_(max_bubble_threshold) {
    filtered_result_ = {};
    oxygen_alarm_ = false;
    oxygen_slope_ = 0.0;
    std::memset(sort_buffer_, 0, sizeof(sort_buffer_));
    std::memset(slope_sort_buffer_, 0, sizeof(slope_sort_buffer_));
}

double DataFilter::calculate_median(std::deque<double>& window) {
    if (window.empty()) return 0.0;

    size_t n = window.size();
    size_t copy_n = std::min(n, MAX_WINDOW_SIZE);

    for (size_t i = 0; i < copy_n; ++i) {
        sort_buffer_[i] = window[i];
    }

    std::sort(sort_buffer_, sort_buffer_ + copy_n);

    if (copy_n % 2 == 0) {
        return (sort_buffer_[copy_n/2 - 1] + sort_buffer_[copy_n/2]) * 0.5;
    } else {
        return sort_buffer_[copy_n/2];
    }
}

double DataFilter::calculate_stddev(const std::deque<double>& window, double mean) {
    if (window.size() < 2) return 0.0;

    double sum_sq = 0.0;
    for (double v : window) {
        double diff = v - mean;
        sum_sq += diff * diff;
    }
    return std::sqrt(sum_sq / static_cast<double>(window.size() - 1));
}

bool DataFilter::is_bubble_anomaly(double value, const std::deque<double>& window) {
    if (window.size() < 5) return false;

    double sum = 0.0;
    for (double v : window) {
        sum += v;
    }
    double mean = sum / static_cast<double>(window.size());

    double stddev = calculate_stddev(window, mean);

    double z_score = stddev > 0.0001 ? std::abs(value - mean) / stddev : 0.0;

    double diff_from_mean = std::abs(value - mean);
    return z_score > 2.0 || diff_from_mean > bubble_threshold_;
}

double DataFilter::median_filter(std::deque<double>& window, double new_value, double threshold) {
    if (!window.empty() && is_bubble_anomaly(new_value, window)) {
        return calculate_median(window);
    }

    window.push_back(new_value);
    while (window.size() > window_size_) {
        window.pop_front();
    }

    return calculate_median(window);
}

double DataFilter::calculate_oxygen_slope() {
    if (oxygen_slope_window_.size() < SLOPE_WINDOW_SIZE) return 0.0;

    size_t n = SLOPE_WINDOW_SIZE;
    double sum_x = 0.0;
    double sum_y = 0.0;
    double sum_xy = 0.0;
    double sum_x2 = 0.0;

    double mean_x = static_cast<double>(n - 1) * 0.5;

    for (size_t i = 0; i < n; ++i) {
        double x = static_cast<double>(i) - mean_x;
        double y = oxygen_slope_window_[i];
        sum_x += x;
        sum_y += y;
        sum_xy += x * y;
        sum_x2 += x * x;
    }

    double denom = sum_x2 - (sum_x * sum_x) / static_cast<double>(n);
    if (std::abs(denom) < 1e-10) return 0.0;

    double slope_per_sample = (sum_xy - sum_x * sum_y / static_cast<double>(n)) / denom;

    double samples_per_second = 30.0;
    return slope_per_sample * samples_per_second;
}

void DataFilter::update_oxygen_alarm() {
    if (oxygen_slope_window_.size() < SLOPE_WINDOW_SIZE) return;

    oxygen_slope_ = calculate_oxygen_slope();

    if (oxygen_slope_ < OXYGEN_SLOPE_ALARM_THRESHOLD) {
        oxygen_alarm_ = true;
    }

    if (oxygen_alarm_ && oxygen_slope_ > 0.1) {
        oxygen_alarm_ = false;
    }
}

const DataFilter::SensorData& DataFilter::filter(const SensorData& raw_data) {
    filtered_result_ = raw_data;

    filtered_result_.salinity = median_filter(salinity_window_, raw_data.salinity, 0.3);
    filtered_result_.oxygen = median_filter(oxygen_window_, raw_data.oxygen, 0.8);

    oxygen_slope_window_.push_back(filtered_result_.oxygen);
    if (oxygen_slope_window_.size() > SLOPE_WINDOW_SIZE) {
        oxygen_slope_window_.pop_front();
    }

    update_oxygen_alarm();

    raw_buffer_.push_back(raw_data);
    if (raw_buffer_.size() > window_size_) {
        raw_buffer_.pop_front();
    }

    return filtered_result_;
}

void DataFilter::reset() {
    raw_buffer_.clear();
    salinity_window_.clear();
    oxygen_window_.clear();
    oxygen_slope_window_.clear();
    filtered_result_ = {};
    oxygen_alarm_ = false;
    oxygen_slope_ = 0.0;
}
