#ifndef DATA_FILTER_H
#define DATA_FILTER_H

#include <deque>
#include <vector>
#include <cmath>
#include <cstdint>

class DataFilter {
public:
    static constexpr size_t MAX_WINDOW_SIZE = 64;
    static constexpr size_t SLOPE_WINDOW_SIZE = 90;

    struct SensorData {
        double salinity;
        double oxygen;
        double temperature;
        uint64_t timestamp;
    };

    DataFilter(size_t window_size = 30, double max_bubble_threshold = 0.5);

    const SensorData& filter(const SensorData& raw_data);

    void reset();

    bool is_oxygen_alarm() const { return oxygen_alarm_; }
    double get_oxygen_slope() const { return oxygen_slope_; }
    void clear_oxygen_alarm() { oxygen_alarm_ = false; }

private:
    size_t window_size_;
    double bubble_threshold_;

    std::deque<SensorData> raw_buffer_;
    std::deque<double> salinity_window_;
    std::deque<double> oxygen_window_;

    std::deque<double> oxygen_slope_window_;

    SensorData filtered_result_;

    double median_filter(std::deque<double>& window, double new_value, double threshold);
    double calculate_median(std::deque<double>& window);
    double calculate_stddev(const std::deque<double>& window, double mean);
    bool is_bubble_anomaly(double value, const std::deque<double>& window);

    double calculate_oxygen_slope();
    void update_oxygen_alarm();

    bool oxygen_alarm_;
    double oxygen_slope_;

    double slope_sort_buffer_[SLOPE_WINDOW_SIZE];
    double sort_buffer_[MAX_WINDOW_SIZE];
};

#endif
